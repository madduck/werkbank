<script lang="ts">
  // shortcut: covers only the elements and fields the engine accepts, switch to
  // bpmn-js-properties-panel when standard BPMN fields are needed.
  import { onMount, untrack } from "svelte";
  import { getDirectory } from "#lib/api/endpoints";
  import type { Directory } from "#lib/api/types";
  import type { MessageKey } from "#lib/i18n/en";
  import { t } from "#lib/i18n/i18n.svelte";
  import { selectLabels } from "#lib/select-labels";
  import { MultiSelect } from "svelte-widgets";
  import {
    addMembers,
    choiceOf,
    choicesFor,
    firstGroupOf,
    kindOf,
    labelOf,
    memberKey,
    refOf,
  } from "./directory";
  import {
    formFields,
    type ExtensionType,
    type Participant,
    type Values,
  } from "./extensions";
  import type { Editor } from "./modeler";
  import WebhookSettings from "./WebhookSettings.svelte";
  import ChoiceList from "#lib/ChoiceList.svelte";
  import { iconChoices } from "#lib/process-icon";
  import FormEditor from "./FormEditor.svelte";
  import DueDate from "./DueDate.svelte";
  import { readRule, writeRule, type Need } from "./rule";

  let {
    editor,
    selected,
    revision,
    loaded,
    nameLocked,
  }: {
    editor: Editor;
    /** The selected step, or null for the process. */
    selected: string | null;
    revision: number;
    /** Goes up with every load of a definition. */
    loaded: number;
    /** The name identifies a deployed process, so it cannot change. */
    nameLocked: boolean;
  } = $props();

  const RULES: { value: string; label: MessageKey }[] = [
    { value: "Completion:one", label: "designer.rule.one" },
    { value: "Completion:majority", label: "designer.rule.majority" },
    { value: "Completion:all", label: "designer.rule.all" },
    { value: "Completion:count", label: "designer.rule.count" },
    { value: "Completion:percent", label: "designer.rule.percent" },
    { value: "Quorum:one", label: "designer.rule.voteOne" },
    { value: "Quorum:majority", label: "designer.rule.voteMajority" },
    { value: "Quorum:all", label: "designer.rule.voteAll" },
    { value: "Quorum:count", label: "designer.rule.voteCount" },
    { value: "Quorum:percent", label: "designer.rule.votePercent" },
  ];

  const OPTIONS: { type: "Veto" | "Note"; label: MessageKey }[] = [
    { type: "Veto", label: "designer.mayBlock" },
    { type: "Note", label: "designer.mayAbstain" },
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
  const participants = $derived(process?.participants() ?? []);

  let directory = $state<Directory | null>(null);
  let directoryFailed = $state(false);
  /** The row whose typed text is not on the list. */
  let invalid = $state<number | null>(null);
  /** The row whose typed name another participant already has. */
  let taken = $state<number | null>(null);
  /** The row whose typed name is empty after trimming. */
  let blank = $state<number | null>(null);
  /** One record per participant row, in the same order. A blank row has no attribute to keep its kind, so the record does. */
  let rows = $state<Row[]>([]);
  const choices = $derived(directory ? choicesFor(directory) : []);
  const people = $derived(choices.filter((c) => c.kind === "person"));
  /** A person in several groups is listed under the first one, because an option has one group. */
  const memberOptions = $derived(
    people.map((c) => ({
      label: c.label,
      value: memberKey(refOf(c)),
      group: firstGroupOf(c, groups),
    })),
  );
  /** A people list with no members is a row whose kind the user chose, because the XML cannot tell it from a blank row. */
  const isPeople = (p: Participant, i: number) =>
    kindOf(p) === "people" &&
    (p.members.length > 0 || rows[i]?.kind === "people");
  /** A typed choice that the list does not have. */
  const problemOf = (p: Participant, i: number) =>
    directory !== null &&
    (invalid === i || (!choiceOf(p, choices) && Boolean(p.group || p.person)));
  const groups = $derived(directory?.groups ?? []);
  /** The shown errors that describe a people list's input. */
  const membersDescribedBy = (p: Participant, i: number) =>
    [
      directoryFailed && "directory-failed",
      p.members.length === 0 && `members-error-${i}`,
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  onMount(() => {
    getDirectory()
      .then((found) => (directory = found))
      .catch(() => (directoryFailed = true));
  });

  /** Takes a choice typed or picked. The whole participant is rewritten, so no old kind stays. */
  function pick(i: number, text: string) {
    const choice = choices.find((c) => c.label === text);
    invalid = choice ? null : i;
    if (!choice) return;
    const { name } = participants[i];
    const all = [...participants];
    all[i] = { ...(name ? { name } : {}), ...refOf(choice), members: [] };
    setParticipants(all);
  }

  /** Writes the participants. A start rule that names one takes that participant's kind in the same edit. */
  function setParticipants(items: Participant[]) {
    const ref = first("StartRule").ref;
    const named = items.find((p) => ref && p.name === ref);
    editor.setParticipants(
      selected,
      items,
      named ? { kind: kindOf(named), ref } : undefined,
    );
  }

  /** Switches a row between a person or group and a people list, which starts with no members. */
  function setKind(i: number, kind: Row["kind"]) {
    invalid = null;
    rows = rows.map((row, n) => (n === i ? { kind } : row));
    const { name } = participants[i];
    const named = name ? { name } : {};
    const all = [...participants];
    all[i] = { ...named, members: [] };
    setParticipants(all);
  }

  /** Renames a participant and every reference to its old name. A blank name or one that another participant has is refused. */
  function changeName(i: number, name: string) {
    if (!name) {
      taken = null;
      blank = i;
      return;
    }
    blank = null;
    if (participants.some((p, n) => n !== i && p.name === name)) {
      taken = i;
      return;
    }
    taken = null;
    const from = participants[i].name;
    const all = [...participants];
    all[i] = { ...all[i], name };
    if (!from) {
      setParticipants(all);
      return;
    }
    const ref = first("StartRule").ref;
    editor.renameParticipant(
      from,
      name,
      all,
      ref === from ? { kind: kindOf(all[i]), ref: name } : undefined,
    );
  }

  function setMembers(i: number, members: Values[]) {
    const all = [...participants];
    all[i] = { ...all[i], members };
    setParticipants(all);
  }

  /** The people that the options name, in order. An option that names no one is skipped. */
  function membersOf(options: { value: string }[]): Values[] {
    return options.flatMap((o) => {
      const choice = people.find((c) => memberKey(refOf(c)) === o.value);
      return choice ? [refOf(choice)] : [];
    });
  }

  function addOptions(i: number, options: { value: string }[]) {
    const added = membersOf(options);
    if (added.length > 0)
      setMembers(i, addMembers(participants[i].members, added));
  }

  // Rows start again when a load happens or the row count changes. Undo and redo that keep the count keep the rows.
  let rowsLoaded = -1;
  $effect.pre(() => {
    const count = participants.length;
    const load = loaded;
    untrack(() => {
      if (rows.length !== count || load !== rowsLoaded) {
        rowsLoaded = load;
        rows = participants.map((): Row => ({ kind: "choice" }));
        taken = null;
        blank = null;
      }
    });
  });

  function title(id: string): string {
    const step = steps.find((s) => s.id === id);
    if (step?.type === "bpmn:StartEvent") return t("designer.startForm");
    return step?.name || t("designer.stepId", { id });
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
    { key: actorKey({ source: "starter" }), label: t("designer.starter") },
    ...participants
      .filter((p): p is Participant & { name: string } => p.name !== undefined)
      .map((p) => ({
        key: actorKey({ source: "participant", ref: p.name }),
        label: t("designer.participant", { name: p.name }),
      })),
    ...otherFields
      .filter((f) => f.people)
      .map((f) => ({
        key: actorKey({ source: "field", step: f.step, field: f.name }),
        label: t("designer.namedIn", { field: f.name, step: title(f.step) }),
      })),
  ]);
  const actor = $derived(
    item?.extensions("Actor").length ? actorKey(first("Actor")) : "",
  );

  const voting = $derived(Boolean(item?.extensions("Quorum").length));
  const expr = $derived(
    first(voting ? "Quorum" : "Completion").expr ?? (voting ? "" : "one"),
  );
  const needed = $derived(readRule(expr));

  /** Clears the other kind of rule first, because a step may have only one. */
  function setRule(value: string) {
    const [type, need] = value.split(":") as ["Completion" | "Quorum", Need];
    const other = type === "Quorum" ? "Completion" : "Quorum";
    const wasVoting = voting;
    const { assigns = [], ends = false } = item?.escalation ?? {};
    if (item?.extensions(other).length) set(other, []);
    // Only a vote has these options.
    if (type === "Completion")
      for (const option of ["Veto", "Note", "Close"] as const)
        if (item?.extensions(option).length) set(option, []);
    set(type, [{ expr: writeRule(need) }]);
    // Nobody takes over a vote, and only work has an arrow from the clock.
    if (
      item &&
      (ends || (type === "Quorum" && assigns.length > 0)) &&
      wasVoting !== (type === "Quorum")
    )
      editor.setEscalation(item.id, {
        assigns: type === "Quorum" ? [] : assigns,
        ends,
      });
  }

  /** People named in a form can neither close a vote nor take over a step. */
  const closers = $derived(
    actors.filter((a) => JSON.parse(a.key).source !== "field"),
  );
  const closer = $derived(
    item?.extensions("Close").length ? actorKey(first("Close")) : "",
  );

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

  type Row = { kind: "choice" | "people" };

  const control =
    "min-h-11 w-full rounded-md border border-control bg-surface px-3 text-fg disabled:opacity-60";
  const small = "min-h-11 rounded-md border border-control px-3";
</script>

{#snippet nameField(help: string)}
  <label class="block">
    <span class="mb-1 block font-medium">{t("designer.name")}</span>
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
  <FormEditor
    {label}
    start={type === "StartForm"}
    zone={process?.timeZone}
    due={Boolean(item?.due)}
    source={first(type).text ?? ""}
    participants={participants
      .map((p) => p.name)
      .filter((n): n is string => Boolean(n))}
    references={[
      ...steps.flatMap((step) =>
        [...step.extensions("Actor"), ...step.extensions("Input")]
          .filter((ref) => ref.step === selected)
          .map((ref) => ref.field),
      ),
      ...(item?.extensions("Deliverable") ?? []).map((ref) => ref.field),
    ]}
    apply={(text) => setOnly(type, { text })}
  />
{/snippet}

<section
  aria-label={t("designer.properties")}
  class="space-y-5 rounded-md border border-border p-4 text-sm lg:max-h-[calc(100dvh-14rem)] lg:overflow-y-auto"
>
  {#if item === null}
    <p class="text-muted">{t("designer.selectStep")}</p>
  {:else if selected === null}
    <h2 class="text-base font-semibold">{t("designer.process")}</h2>
    {@render nameField(
      nameLocked ? t("designer.nameLocked") : t("designer.nameHelp"),
    )}

    <label class="block font-medium">
      {t("designer.zone")}
      <input
        class={control}
        value={item.timeZone ?? ""}
        aria-describedby="zone-help"
        onchange={(e) => editor.setTimeZone(e.currentTarget.value)}
      />
    </label>
    <p id="zone-help" class="text-muted">
      {t("designer.zoneHelp")}
    </p>
    <fieldset class="space-y-3">
      <legend class="mb-2 font-medium">{t("designer.iconLabel")}</legend>
      <p class="text-muted">{t("designer.iconHelp")}</p>
      <ChoiceList
        items={iconChoices}
        value={item.extensions("Icon")[0]?.name ?? null}
        label={t("designer.iconLabel")}
        placeholder={t("designer.iconNone")}
        clearLabel={t("designer.iconClear")}
        onchange={(name) => set("Icon", name ? [{ name }] : [])}
      />
    </fieldset>
    <fieldset class="space-y-3">
      <legend class="mb-2 font-medium">{t("definitions.participants")}</legend>
      <p class="text-muted">
        {t("designer.participantsHelp")}
      </p>
      {#if directoryFailed}
        <p id="directory-failed" role="alert" class="text-danger">
          {t("designer.directoryFailed")}
        </p>
      {:else if directory === null}
        <p class="text-muted">{t("designer.directoryLoading")}</p>
      {/if}
      <datalist id="participant-choices">
        {#each choices as c (c.label)}
          <option value={c.label}></option>
        {/each}
      </datalist>
      {#each participants as p, i (i)}
        <div class="space-y-2 rounded-md border border-border p-3">
          <input
            class={control}
            aria-label={t("designer.participantName", { number: i + 1 })}
            placeholder={t("designer.nameInProcess")}
            value={p.name ?? ""}
            aria-describedby={blank === i
              ? `name-blank-${i}`
              : taken === i
                ? `name-taken-${i}`
                : undefined}
            onchange={(e) => changeName(i, e.currentTarget.value.trim())}
          />
          {#if blank === i}
            <p id={`name-blank-${i}`} role="alert" class="text-danger">
              {t("designer.nameBlank")}
            </p>
          {/if}
          {#if taken === i}
            <p id={`name-taken-${i}`} role="alert" class="text-danger">
              {t("designer.nameTaken")}
            </p>
          {/if}
          <label class="block">
            <span class="mb-1 block font-medium">
              {t("designer.participantKind", { number: i + 1 })}
            </span>
            <select
              class={control}
              value={isPeople(p, i) ? "people" : "choice"}
              onchange={(e) => setKind(i, e.currentTarget.value as Row["kind"])}
            >
              <option value="choice">{t("designer.personOrGroup")}</option>
              <option value="people">{t("designer.peopleList")}</option>
            </select>
          </label>
          {#if isPeople(p, i)}
            <span class="mb-1 block font-medium">
              {t("designer.members", { number: i + 1 })}
            </span>
            <MultiSelect
              labels={selectLabels()}
              id={`members-${i}`}
              aria-label={t("designer.members", { number: i + 1 })}
              aria-describedby={membersDescribedBy(p, i)}
              placeholder={t("designer.filterPeople")}
              disabled={directory === null}
              options={memberOptions}
              value={p.members.map((m) => ({
                label: labelOf(m, people),
                value: memberKey(m),
              }))}
              group_select_all
              on_add={({ option }) => addOptions(i, [option])}
              on_select_all={({ options }) => addOptions(i, options)}
              on_remove={({ option }) =>
                setMembers(
                  i,
                  p.members.filter((m) => memberKey(m) !== option.value),
                )}
              on_remove_all={({ options }) => {
                const keys = new Set(options.map((o) => o.value));
                setMembers(
                  i,
                  p.members.filter((m) => !keys.has(memberKey(m))),
                );
              }}
            />
            {#if p.members.length === 0}
              <p id={`members-error-${i}`} role="alert" class="text-danger">
                {t("designer.addPerson")}
              </p>
            {/if}
          {:else}
            <input
              class={control}
              list="participant-choices"
              aria-label={t("designer.personOrGroupOf", { number: i + 1 })}
              aria-describedby={problemOf(p, i)
                ? `participant-problem-${i}`
                : undefined}
              placeholder={t("designer.filterAll")}
              disabled={directory === null}
              value={choiceOf(p, choices)?.label ?? p.group ?? p.person ?? ""}
              onchange={(e) => pick(i, e.currentTarget.value.trim())}
            />
            {#if problemOf(p, i)}
              <p
                id={`participant-problem-${i}`}
                role="alert"
                class="text-danger"
              >
                {t("designer.chooseListed")}
              </p>
            {/if}
          {/if}
          <button
            type="button"
            class={small}
            aria-label={t("designer.removeParticipant", {
              name: p.name ?? i + 1,
            })}
            onclick={() => {
              invalid = null;
              rows = rows.filter((_, n) => n !== i);
              setParticipants(participants.filter((_, n) => n !== i));
            }}
          >
            {t("common.remove")}
          </button>
        </div>
      {/each}
      <button
        type="button"
        class={small}
        onclick={() => {
          rows = [...rows, { kind: "choice" }];
          setParticipants([...participants, { members: [] }]);
        }}
      >
        {t("designer.addParticipant")}
      </button>
    </fieldset>

    <label class="block">
      <span class="mb-1 block font-medium">{t("designer.whoStarts")}</span>
      <select
        class={control}
        value={first("StartRule").ref ?? ""}
        onchange={(e) => {
          const ref = e.currentTarget.value;
          const chosen = participants.find((p) => p.name === ref);
          if (chosen) setOnly("StartRule", { kind: kindOf(chosen), ref });
        }}
      >
        <option value="" disabled>{t("designer.chooseParticipant")}</option>
        {#each participants.filter((p) => p.name) as p, i (i)}
          <option value={p.name}>{p.name}</option>
        {/each}
      </select>
    </label>

    <WebhookSettings
      hooks={item.extensions("Webhook")}
      process={item.name}
      steps={steps.filter((s) => s.type === "bpmn:UserTask")}
      onChange={(hooks) => set("Webhook", hooks)}
    />
  {:else if item.type === "bpmn:StartEvent"}
    <h2 class="text-base font-semibold">{t("designer.start")}</h2>
    {@render nameField(t("designer.diagramOnly"))}
    {@render formField("StartForm", t("designer.startForm"))}
  {:else if item.type === "bpmn:UserTask"}
    <h2 class="text-base font-semibold">{t("designer.step")}</h2>
    {@render nameField(t("designer.stepNameHelp"))}

    <label class="block">
      <span class="mb-1 block font-medium">{t("designer.whoDoes")}</span>
      <select
        class={control}
        value={actor}
        onchange={(e) => set("Actor", [JSON.parse(e.currentTarget.value)])}
      >
        <option value="" disabled>{t("designer.chooseActor")}</option>
        {#if actor && !actors.some((a) => a.key === actor)}
          <option value={actor} disabled>{t("designer.gone")}</option>
        {/if}
        {#each actors as a (a.key)}
          <option value={a.key}>{a.label}</option>
        {/each}
      </select>
    </label>

    <label class="block">
      <span class="mb-1 block font-medium">{t("designer.finished")}</span>
      <select
        class={control}
        value={needed.need
          ? `${voting ? "Quorum" : "Completion"}:${needed.need}`
          : ""}
        onchange={(e) => setRule(e.currentTarget.value)}
      >
        {#if !needed.need}<option value="" disabled>{expr}</option>{/if}
        {#each RULES as r (r.value)}
          <option value={r.value}>{t(r.label)}</option>
        {/each}
      </select>
    </label>

    {#if needed.need === "count" || needed.need === "percent"}
      {let need = $derived(needed.need)}
      <label class="block">
        <span class="mb-1 block font-medium">
          {t(
            need === "count"
              ? "designer.rule.people"
              : "designer.rule.percentage",
          )}
        </span>
        <input
          class={control}
          type="number"
          required
          min="1"
          max={need === "count" ? 9999 : 100}
          value={needed.number}
          aria-describedby="rule-help"
          onchange={(e) => {
            if (e.currentTarget.reportValidity())
              set(voting ? "Quorum" : "Completion", [
                { expr: writeRule(need, e.currentTarget.valueAsNumber) },
              ]);
          }}
        />
      </label>
      <p id="rule-help" class="text-muted">
        {t(
          need === "count"
            ? "designer.rule.countHelp"
            : "designer.rule.percentHelp",
        )}
      </p>
    {/if}

    {#if voting}
      {#each OPTIONS as option (option.type)}
        <label class="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={item.extensions(option.type).length > 0}
            aria-describedby="paths-help"
            onchange={(e) =>
              e.currentTarget.checked
                ? editor.allow(item.id, option.type, {})
                : set(option.type, [])}
          />
          {t(option.label)}
        </label>
      {/each}
      <label class="block">
        <span class="mb-1 block font-medium">{t("designer.closes")}</span>
        <select
          class={control}
          value={closer}
          aria-describedby="closes-help"
          onchange={(e) => {
            const { value } = e.currentTarget;
            if (value) editor.allow(item.id, "Close", JSON.parse(value));
            else set("Close", []);
          }}
        >
          <option value="">{t("designer.closesItself")}</option>
          {#if closer && !closers.some((c) => c.key === closer)}
            <option value={closer} disabled>{t("designer.gone")}</option>
          {/if}
          {#each closers as c (c.key)}
            <option value={c.key}>{c.label}</option>
          {/each}
        </select>
      </label>
      <p id="closes-help" class="text-muted">{t("designer.closesHelp")}</p>
      <p id="paths-help" class="text-muted">{t("designer.pathsHelp")}</p>
    {/if}

    <DueDate
      due={item.due}
      zone={process?.timeZone}
      onChange={(due) => editor.setDue(item.id, due)}
      escalation={item.escalation}
      vote={voting}
      people={closers}
      onEscalate={(escalation) => editor.setEscalation(item.id, escalation)}
    />

    <label class="block">
      <span class="mb-1 block font-medium">{t("designer.buttonText")}</span>
      <input
        class={control}
        placeholder={t("designer.buttonExample")}
        value={first("Label").action ?? ""}
        onchange={(e) =>
          setOnly("Label", {
            ...first("Label"),
            action: e.currentTarget.value.trim(),
          })}
      />
    </label>
    <label class="block">
      <span class="mb-1 block font-medium">{t("designer.doneText")}</span>
      <input
        class={control}
        placeholder={t("designer.doneExample")}
        value={first("Label").done ?? ""}
        onchange={(e) =>
          setOnly("Label", {
            ...first("Label"),
            done: e.currentTarget.value.trim(),
          })}
      />
    </label>

    {@render formField("Form", t("designer.form"))}

    <fieldset>
      <legend class="mb-2 font-medium">
        {t("designer.inputs")}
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
        <p class="text-muted">{t("designer.noInputs")}</p>
      {/each}
    </fieldset>

    <fieldset class="space-y-3">
      <legend class="mb-2 font-medium">{t("designer.deliverables")}</legend>
      <p class="text-muted">
        {t("designer.deliverablesHelp")}
      </p>
      {#each item.extensions("Deliverable") as d, i (i)}
        <div class="flex gap-2">
          <select
            class={control}
            aria-label={t("designer.deliverableField", { number: i + 1 })}
            value={d.field ?? ""}
            onchange={(e) =>
              change("Deliverable", i, { field: e.currentTarget.value })}
          >
            <option value="" disabled>{t("designer.field")}</option>
            {#each ownFields as f (f.name)}
              <option value={f.name}>{f.name}</option>
            {/each}
          </select>
          <select
            class={control}
            aria-label={t("designer.deliverableRecipient", { number: i + 1 })}
            value={d.recipient ?? ""}
            onchange={(e) =>
              change("Deliverable", i, { recipient: e.currentTarget.value })}
          >
            <option value="" disabled>{t("designer.recipient")}</option>
            <option value="starter">{t("designer.starter")}</option>
            {#each participants.filter((p) => p.name) as p, n (n)}
              <option value={p.name}>{p.name}</option>
            {/each}
          </select>
          <button
            type="button"
            class={small}
            aria-label={t("designer.removeDeliverable", { number: i + 1 })}
            onclick={() => remove("Deliverable", i)}
          >
            {t("common.remove")}
          </button>
        </div>
      {/each}
      <button
        type="button"
        class={small}
        onclick={() =>
          set("Deliverable", [...item.extensions("Deliverable"), {}])}
      >
        {t("designer.addDeliverable")}
      </button>
    </fieldset>

    <label class="flex min-h-11 items-center gap-2">
      <input
        type="checkbox"
        checked={item.extensions("Proxy").length > 0}
        onchange={(e) => set("Proxy", e.currentTarget.checked ? [{}] : [])}
      />
      {t("designer.proxy")}
    </label>
  {:else}
    <h2 class="text-base font-semibold">
      {item.type === "bpmn:SequenceFlow"
        ? t("designer.connection")
        : item.type === "bpmn:EndEvent"
          ? t("designer.end")
          : item.type === "bpmn:ExclusiveGateway"
            ? t("designer.choice")
            : t("designer.gateway")}
    </h2>
    {#if item.outcome !== null}
      <label class="block">
        <span class="mb-1 block font-medium">{t("designer.outcome.for")}</span>
        <select
          class={control}
          value={item.outcome}
          onchange={(e) => editor.setOutcome(item.id, e.currentTarget.value)}
        >
          <option value="">{t("designer.outcome.any")}</option>
          <option value="ok">{t("designer.outcome.approved")}</option>
          <option value="veto">{t("designer.outcome.unapproved")}</option>
          <option value="expired">{t("designer.outcome.short")}</option>
        </select>
      </label>
    {/if}
    {@render nameField(
      item.type === "bpmn:EndEvent"
        ? t("designer.endHelp")
        : item.type === "bpmn:ExclusiveGateway"
          ? t("designer.choiceHelp")
          : t("designer.diagramOnly"),
    )}
  {/if}
</section>
