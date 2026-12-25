<script lang="ts">
  // shortcut: covers only the elements and fields the engine accepts, switch to
  // bpmn-js-properties-panel when standard BPMN fields are needed.
  import { formFields, type ExtensionType, type Values } from "./extensions";
  import type { Editor } from "./modeler";

  let {
    editor,
    selected,
    revision,
    nameLocked,
  }: {
    editor: Editor;
    /** The selected step, or null for the process. */
    selected: string | null;
    revision: number;
    /** The name identifies a deployed process, so it cannot change. */
    nameLocked: boolean;
  } = $props();

  /** The run events a webhook can receive (engine docs/processes.md). */
  const EVENTS = [
    "RunStarted",
    "StepActivated",
    "TaskCreated",
    "TaskSubmitted",
    "ActivationClosed",
    "StepCompleted",
    "RunCompleted",
    "RunCancelled",
    "RunArchived",
    "RunRenamed",
  ];
  const RULES = [
    { value: "Completion:one", label: "One person finishes it" },
    { value: "Completion:all", label: "Everyone must finish it" },
    { value: "Quorum:one", label: "Vote: one vote is enough" },
    { value: "Quorum:all", label: "Vote: everyone must vote" },
  ];

  // bpmn-js is not reactive, so `revision` makes these read it again after each edit.
  const current = $derived.by(() => {
    void revision;
    return {
      process: editor.read(null),
      item: editor.read(selected),
      steps: editor.steps(),
    };
  });
  const process = $derived(current.process);
  const item = $derived(current.item);
  const steps = $derived(current.steps);
  const participants = $derived(process?.extensions("Participant") ?? []);

  function title(id: string): string {
    const step = steps.find((s) => s.id === id);
    if (step?.type === "bpmn:StartEvent") return "Start form";
    return step?.name || `step ${id}`;
  }
  const first = (type: ExtensionType): Values =>
    item?.extensions(type)[0] ?? {};

  /** Every field of the start form and of the other steps' forms. */
  const otherFields = $derived(
    steps
      .filter((s) => s.id !== item?.id)
      .flatMap((s) => {
        const [form] = [...s.extensions("StartForm"), ...s.extensions("Form")];
        return formFields(form?.text ?? "").map((field) => ({
          ...field,
          step: s.id,
        }));
      }),
  );
  const ownFields = $derived(formFields(first("Form").text ?? ""));

  function set(type: ExtensionType, items: Values[]) {
    editor.setExtensions(selected, type, items);
  }

  /** Changes one of several extensions. An empty value removes the attribute. */
  function change(type: ExtensionType, index: number, values: Values) {
    const items = item?.extensions(type) ?? [];
    items[index] = withoutBlanks({ ...items[index], ...values });
    set(type, items);
  }

  function remove(type: ExtensionType, index: number) {
    set(type, item?.extensions(type).filter((_, i) => i !== index) ?? []);
  }

  const withoutBlanks = (values: Values): Values =>
    Object.fromEntries(Object.entries(values).filter(([, v]) => v !== ""));

  /** Adds, changes or removes an extension that a step has at most once. */
  function setOnly(type: ExtensionType, values: Values) {
    const filled = withoutBlanks(values);
    set(type, Object.keys(filled).length > 0 ? [filled] : []);
  }

  // Attribute order differs between files, so options are compared in one fixed order.
  const actorKey = ({ source, ref, step, field }: Values) =>
    JSON.stringify({ source, ref, step, field });
  const actors = $derived([
    { key: actorKey({ source: "starter" }), label: "Whoever started the run" },
    ...participants
      .filter((p) => p.name)
      .map((p) => ({
        key: actorKey({ source: "participant", ref: p.name }),
        label: `Participant ${p.name}`,
      })),
    ...otherFields
      .filter((f) => f.people)
      .map((f) => ({
        key: actorKey({ source: "field", step: f.step, field: f.name }),
        label: `People named in “${f.name}” of ${title(f.step)}`,
      })),
  ]);
  const actor = $derived(
    item?.extensions("Actor").length ? actorKey(first("Actor")) : "",
  );

  const rule = $derived(
    item?.extensions("Quorum").length
      ? `Quorum:${first("Quorum").expr}`
      : `Completion:${first("Completion").expr ?? "one"}`,
  );

  /** Clears the other kind of rule first, because a step may have only one. */
  function setRule(value: string) {
    const [type, expr] = value.split(":") as ["Completion" | "Quorum", string];
    const other = type === "Quorum" ? "Completion" : "Quorum";
    if (item?.extensions(other).length) set(other, []);
    set(type, [{ expr }]);
  }

  const inputs = $derived(item?.extensions("Input") ?? []);
  const sameInput = (a: Values, b: Values) =>
    a.step === b.step && a.field === b.field;
  /** The available fields, and any chosen field that no longer exists, so it can be cleared. */
  const inputChoices = $derived.by(() => {
    const available: Values[] = otherFields.map((f) => ({
      step: f.step,
      field: f.name,
    }));
    const lost = inputs.filter((i) => !available.some((a) => sameInput(a, i)));
    return [...available, ...lost];
  });

  function toggleInput(choice: Values, on: boolean) {
    const rest = inputs.filter((i) => !sameInput(i, choice));
    set("Input", on ? [...rest, choice] : rest);
  }

  function toggleEvent(index: number, name: string, on: boolean) {
    const hook = item?.extensions("Webhook")[index];
    const chosen = (hook?.events ?? "").split(/\s+/);
    const events = EVENTS.filter((e) =>
      e === name ? on : chosen.includes(e),
    ).join(" ");
    change("Webhook", index, { events });
  }

  const control =
    "min-h-11 w-full rounded-md border border-border bg-surface px-3 text-fg disabled:opacity-60";
  const small = "min-h-11 rounded-md border border-border px-3";
</script>

{#snippet nameField(help: string)}
  <label class="block">
    <span class="mb-1 block font-medium">Name</span>
    <input
      class={control}
      value={item?.name}
      disabled={selected === null && nameLocked}
      aria-describedby="name-help"
      onchange={(e) => editor.rename(selected, e.currentTarget.value)}
    />
  </label>
  <p id="name-help" class="text-muted">{help}</p>
{/snippet}

{#snippet formField(type: "Form" | "StartForm", label: string)}
  <label class="block">
    <span class="mb-1 block font-medium">{label}</span>
    <textarea
      class="{control} py-2 font-mono text-xs"
      rows="10"
      spellcheck="false"
      aria-describedby="form-help"
      value={first(type).text ?? ""}
      onchange={(e) => setOnly(type, { text: e.currentTarget.value.trim() })}
    ></textarea>
  </label>
  <p id="form-help" class="text-muted">
    JSON Schema. Leave it empty for no form. Example:
    <code class="break-all">
      {'{"type": "object", "required": ["note"], "properties": {"note": {"type": "string", "maxLength": 500}}}'}
    </code>
  </p>
{/snippet}

<section
  aria-label="Properties"
  class="space-y-5 rounded-md border border-border p-4 text-sm lg:max-h-[calc(100dvh-14rem)] lg:overflow-y-auto"
>
  {#if item === null}
    <p class="text-muted">Select a step to change it.</p>
  {:else if selected === null}
    <h2 class="text-base font-semibold">Process</h2>
    {@render nameField(
      nameLocked
        ? "The name identifies the process, so it cannot change after the first deployment."
        : "The name identifies the process. It cannot change after the first deployment.",
    )}

    <fieldset class="space-y-3">
      <legend class="mb-2 font-medium">Participants</legend>
      <p class="text-muted">
        The people and groups who can take part. Groups go by their name, people
        by their username.
      </p>
      {#each participants as p, i (i)}
        {let kind = $derived(p.person === undefined ? "group" : "person")}
        <div class="space-y-2 rounded-md border border-border p-3">
          <input
            class={control}
            aria-label={`Name of participant ${i + 1}`}
            placeholder="Name in this process"
            value={p.name ?? ""}
            onchange={(e) =>
              change("Participant", i, { name: e.currentTarget.value.trim() })}
          />
          <div class="flex gap-2">
            <select
              class="{control} w-28"
              aria-label={`Kind of participant ${i + 1}`}
              value={kind}
              onchange={(e) => {
                const ref = p[kind] ?? "";
                const all = [...participants];
                // Kept even when blank, because it says which kind this is.
                all[i] = {
                  ...(p.name ? { name: p.name } : {}),
                  [e.currentTarget.value]: ref,
                };
                set("Participant", all);
              }}
            >
              <option value="group">Group</option>
              <option value="person">Person</option>
            </select>
            <input
              class={control}
              aria-label={`Group or username of participant ${i + 1}`}
              placeholder={kind === "group" ? "Group name" : "Username"}
              value={p[kind] ?? ""}
              onchange={(e) => {
                const all = [...participants];
                all[i] = { ...p, [kind]: e.currentTarget.value.trim() };
                set("Participant", all);
              }}
            />
          </div>
          {#if kind === "person"}
            <input
              class={control}
              aria-label={`Sign-in provider of participant ${i + 1}`}
              placeholder="Sign-in provider (default: local)"
              value={p.provider ?? ""}
              onchange={(e) =>
                change("Participant", i, {
                  provider: e.currentTarget.value.trim(),
                })}
            />
          {/if}
          <button
            type="button"
            class={small}
            aria-label={`Remove participant ${p.name ?? i + 1}`}
            onclick={() => remove("Participant", i)}
          >
            Remove
          </button>
        </div>
      {/each}
      <button
        type="button"
        class={small}
        onclick={() => set("Participant", [...participants, { group: "" }])}
      >
        Add participant
      </button>
    </fieldset>

    <label class="block">
      <span class="mb-1 block font-medium">Who may start it</span>
      <select
        class={control}
        value={first("StartRule").ref ?? ""}
        onchange={(e) => {
          const ref = e.currentTarget.value;
          const chosen = participants.find((p) => p.name === ref);
          setOnly("StartRule", {
            kind: chosen?.person === undefined ? "group" : "person",
            ref,
          });
        }}
      >
        <option value="" disabled>Choose a participant</option>
        {#each participants.filter((p) => p.name) as p, i (i)}
          <option value={p.name}>{p.name}</option>
        {/each}
      </select>
    </label>

    <fieldset class="space-y-3">
      <legend class="mb-2 font-medium">Webhooks</legend>
      <p class="text-muted">
        Tell other systems about events. An administrator sets the address of
        each webhook.
      </p>
      {#each item.extensions("Webhook") as hook, i (i)}
        <div class="space-y-2 rounded-md border border-border p-3">
          <input
            class={control}
            aria-label={`Name of webhook ${i + 1}`}
            placeholder="Name, such as finance-system"
            value={hook.name ?? ""}
            onchange={(e) =>
              change("Webhook", i, { name: e.currentTarget.value.trim() })}
          />
          {#each EVENTS as name (name)}
            <label class="flex min-h-8 items-center gap-2">
              <input
                type="checkbox"
                checked={(hook.events ?? "").split(/\s+/).includes(name)}
                onchange={(e) => toggleEvent(i, name, e.currentTarget.checked)}
              />
              {name}
            </label>
          {/each}
          <button
            type="button"
            class={small}
            aria-label={`Remove webhook ${hook.name ?? i + 1}`}
            onclick={() => remove("Webhook", i)}
          >
            Remove
          </button>
        </div>
      {/each}
      <button
        type="button"
        class={small}
        onclick={() => set("Webhook", [...item.extensions("Webhook"), {}])}
      >
        Add webhook
      </button>
    </fieldset>
  {:else if item.type === "bpmn:StartEvent"}
    <h2 class="text-base font-semibold">Start</h2>
    {@render nameField("Shown on the diagram only.")}
    {@render formField("StartForm", "Start form")}
  {:else if item.type === "bpmn:UserTask"}
    <h2 class="text-base font-semibold">Step</h2>
    {@render nameField("What people see in their task list.")}

    <label class="block">
      <span class="mb-1 block font-medium">Who does it</span>
      <select
        class={control}
        value={actor}
        onchange={(e) => set("Actor", [JSON.parse(e.currentTarget.value)])}
      >
        <option value="" disabled>Choose who does this step</option>
        {#if actor && !actors.some((a) => a.key === actor)}
          <option value={actor} disabled>No longer available</option>
        {/if}
        {#each actors as a (a.key)}
          <option value={a.key}>{a.label}</option>
        {/each}
      </select>
    </label>

    <label class="block">
      <span class="mb-1 block font-medium">When it is finished</span>
      <select
        class={control}
        value={rule}
        onchange={(e) => setRule(e.currentTarget.value)}
      >
        {#each RULES as r (r.value)}
          <option value={r.value}>{r.label}</option>
        {/each}
      </select>
    </label>

    <label class="block">
      <span class="mb-1 block font-medium">Button text</span>
      <input
        class={control}
        placeholder="Such as Sign off"
        value={first("Label").action ?? ""}
        onchange={(e) =>
          setOnly("Label", {
            ...first("Label"),
            action: e.currentTarget.value.trim(),
          })}
      />
    </label>
    <label class="block">
      <span class="mb-1 block font-medium">Text when done</span>
      <input
        class={control}
        placeholder="Such as Signed off"
        value={first("Label").done ?? ""}
        onchange={(e) =>
          setOnly("Label", {
            ...first("Label"),
            done: e.currentTarget.value.trim(),
          })}
      />
    </label>

    {@render formField("Form", "Form")}

    <fieldset>
      <legend class="mb-2 font-medium">
        Shows answers from the start form and earlier steps
      </legend>
      {#each inputChoices as choice (`${choice.step} ${choice.field}`)}
        <label class="flex min-h-8 items-center gap-2">
          <input
            type="checkbox"
            checked={inputs.some((i) => sameInput(i, choice))}
            onchange={(e) => toggleInput(choice, e.currentTarget.checked)}
          />
          {title(choice.step ?? "")}: {choice.field}
        </label>
      {:else}
        <p class="text-muted">No other form has a field.</p>
      {/each}
    </fieldset>

    <fieldset class="space-y-3">
      <legend class="mb-2 font-medium">Deliverables</legend>
      <p class="text-muted">
        Answers of this step that someone receives as a result.
      </p>
      {#each item.extensions("Deliverable") as d, i (i)}
        <div class="flex gap-2">
          <select
            class={control}
            aria-label={`Field of deliverable ${i + 1}`}
            value={d.field ?? ""}
            onchange={(e) =>
              change("Deliverable", i, { field: e.currentTarget.value })}
          >
            <option value="" disabled>Field</option>
            {#each ownFields as f (f.name)}
              <option value={f.name}>{f.name}</option>
            {/each}
          </select>
          <select
            class={control}
            aria-label={`Recipient of deliverable ${i + 1}`}
            value={d.recipient ?? ""}
            onchange={(e) =>
              change("Deliverable", i, { recipient: e.currentTarget.value })}
          >
            <option value="" disabled>Recipient</option>
            <option value="starter">Whoever started the run</option>
            {#each participants.filter((p) => p.name) as p, n (n)}
              <option value={p.name}>{p.name}</option>
            {/each}
          </select>
          <button
            type="button"
            class={small}
            aria-label={`Remove deliverable ${i + 1}`}
            onclick={() => remove("Deliverable", i)}
          >
            Remove
          </button>
        </div>
      {/each}
      <button
        type="button"
        class={small}
        onclick={() =>
          set("Deliverable", [...item.extensions("Deliverable"), {}])}
      >
        Add deliverable
      </button>
    </fieldset>

    <label class="flex min-h-11 items-center gap-2">
      <input
        type="checkbox"
        checked={item.extensions("Proxy").length > 0}
        onchange={(e) => set("Proxy", e.currentTarget.checked ? [{}] : [])}
      />
      Administrators may complete it for someone else
    </label>
  {:else}
    <h2 class="text-base font-semibold">
      {item.type === "bpmn:SequenceFlow"
        ? "Connection"
        : item.type === "bpmn:EndEvent"
          ? "End"
          : "Gateway"}
    </h2>
    {@render nameField("Shown on the diagram only.")}
  {/if}
</section>
