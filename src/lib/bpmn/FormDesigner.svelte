<script lang="ts">
  import type { Field } from "#lib/forms/schema";
  import {
    editFields,
    kinds,
    newProperty,
    weekdays,
    type Design,
    type Kind,
    type Property,
  } from "./form-design";

  let {
    schema,
    fields,
    start,
    participants,
    references,
    update,
  }: {
    schema: Design;
    fields: Field[];
    start: boolean;
    participants: string[];
    references: string[];
    update: (schema: Design) => void;
  } = $props();

  let index = $state(0);
  const field = $derived(fields[index]);
  const pools = $derived(
    fields.filter((f) => f.kind === "people").map((f) => f.name),
  );
  const property = $derived(field && schema.properties[field.name]);
  const rule = $derived(
    property?.["x-pw-default-date"] as Property | undefined,
  );
  const mode = $derived(
    rule
      ? Object.keys(rule)[0]
      : property?.default !== undefined
        ? "fixed"
        : "none",
  );
  const linked = $derived(field && references.includes(field.name));
  const extra = $derived.by(() => {
    if (!field) return false;
    const template = newProperty(
      field.integer ? "integer" : field.kind,
      "",
      "",
    );
    return (
      Object.keys(property).some(
        (key) =>
          key !== "title" &&
          key !== "description" &&
          !(
            field.kind === "date" &&
            ["default", "x-pw-default-date"].includes(key)
          ) &&
          !Object.hasOwn(template, key),
      ) ||
      (field.kind === "people" &&
        Object.keys(property.items as Property).some(
          (key) => !["type", "maxLength"].includes(key),
        ))
    );
  });
  let addButton: HTMLButtonElement;
  const used = $derived(
    fields.some((f) => f.of === field?.name && f.of !== undefined),
  );
  const button =
    "min-h-11 rounded-md border border-border px-3 disabled:opacity-50";
  const input =
    "block w-full min-h-11 rounded-md border border-border bg-surface px-2 text-fg";

  function add() {
    if (!addButton.form?.reportValidity()) return;
    let n = fields.length + 1;
    while (Object.hasOwn(schema.properties, `field${n}`)) n++;
    index = fields.length;
    update({
      ...schema,
      properties: {
        ...schema.properties,
        [`field${n}`]: newProperty("text", "", ""),
      },
    });
  }

  function change(action: "up" | "down" | "duplicate" | "remove") {
    if (action !== "remove" && !addButton.form?.reportValidity()) return;
    const next = editFields(schema, index, action);
    if (action === "remove")
      index = Math.max(0, Math.min(index, fields.length - 2));
    else index += action === "up" ? -1 : 1;
    update(next);
  }

  function replace(next: Property) {
    update({
      ...schema,
      properties: { ...schema.properties, [field.name]: next },
    });
  }

  function patch(changes: Property) {
    replace({ ...property, ...changes });
  }

  function rename(input: HTMLInputElement) {
    const name = input.value.trim();
    const invalid =
      !name ||
      /^\d+$/.test(name) ||
      (name !== field.name && Object.hasOwn(schema.properties, name));
    input.setCustomValidity(
      invalid
        ? "Enter a unique field name that contains more than digits."
        : "",
    );
    if (!invalid) update(editFields(schema, index, "rename", name));
  }

  function choices(input: HTMLTextAreaElement) {
    const options = input.value.split("\n");
    const invalid =
      options.some((o) => !o.trim()) ||
      new Set(options).size !== options.length;
    input.setCustomValidity(
      invalid ? "Enter one distinct choice per line. Remove empty lines." : "",
    );
    if (!invalid)
      patch({
        enum: options,
        maxLength: options.reduce(
          (length, option) => Math.max(length, [...option].length),
          Number(property.maxLength ?? 0),
        ),
      });
  }
</script>

<div class="flex flex-wrap gap-2">
  <button type="button" class={button} bind:this={addButton} onclick={add}>
    Add field
  </button>
  {#if field}
    <button type="button" class={button} onclick={() => change("duplicate")}>
      Duplicate
    </button>
    <button
      type="button"
      class={button}
      disabled={linked || used}
      onclick={() => change("remove")}
    >
      Remove
    </button>
  {/if}
</div>
{#if field}
  <label class="block">
    Field
    <select
      class={input}
      value={index}
      onchange={(e) => {
        if (e.currentTarget.form?.reportValidity())
          index = e.currentTarget.selectedIndex;
        else e.currentTarget.selectedIndex = index;
      }}
    >
      {#each fields as f, i}<option value={i}>
          {i + 1}. {f.name} · {kinds[f.integer ? "integer" : f.kind]}
        </option>{/each}
    </select>
  </label>
  <div class="flex flex-wrap gap-2">
    <button
      type="button"
      class={button}
      disabled={index === 0}
      onclick={() => change("up")}
    >
      Move up
    </button>
    <button
      type="button"
      class={button}
      disabled={index === fields.length - 1}
      onclick={() => change("down")}
    >
      Move down
    </button>
  </div>
  {#key `${index}:${fields.length}`}
    {#if linked}<p class="text-muted">
        An actor, input or deliverable uses this field. Remove that reference
        before you rename, change the type or remove the field.
      </p>{/if}
    {#if used}<p class="text-muted">
        A person field uses this selection. Change that field before you change
        the type or remove this selection.
      </p>{/if}
    <label class="block">
      Field name
      <input
        class={input}
        disabled={linked}
        value={field.name}
        onchange={(e) => rename(e.currentTarget)}
      />
    </label>
    <label class="block">
      Label
      <input
        class={input}
        value={String(property.title ?? "")}
        oninput={(e) => patch({ title: e.currentTarget.value || undefined })}
      />
    </label>
    <label class="block">
      Description
      <textarea
        class={input}
        value={field.description ?? ""}
        oninput={(e) =>
          patch({ description: e.currentTarget.value || undefined })}
      ></textarea>
    </label>
    <label class="flex min-h-11 items-center gap-2">
      <input
        type="checkbox"
        checked={field.required}
        onchange={(e) => {
          const required = new Set(schema.required);
          if (e.currentTarget.checked) required.add(field.name);
          else required.delete(field.name);
          update({
            ...schema,
            required: required.size ? [...required] : undefined,
          });
        }}
      /> Required
    </label>
    {#if extra}<p class="text-muted">
        This field has extra settings. Change its type in JSON to keep those
        settings.
      </p>{/if}
    <label class="block">
      Field type
      <select
        class={input}
        value={field.integer ? "integer" : field.kind}
        disabled={linked || used || extra}
        onchange={(e) =>
          replace({
            title: property.title,
            description: property.description,
            ...newProperty(
              e.currentTarget.value as Kind,
              participants[0],
              pools.find((name) => name !== field.name) ?? "",
            ),
          })}
      >
        {#each Object.entries(kinds) as [kind, title]}
          <option
            value={kind}
            disabled={(kind === "people" && !participants.length) ||
              (kind === "person" && !pools.some((name) => name !== field.name))}
          >
            {title}
          </option>
        {/each}
      </select>
    </label>
    {#if field.kind === "date"}
      <label class="block">
        Suggested date
        <select
          class={input}
          value={mode}
          onchange={(e) => {
            const key = e.currentTarget.value;
            patch({
              default: key === "fixed" ? "" : undefined,
              "x-pw-default-date":
                key === "fixed" || key === "none"
                  ? undefined
                  : { [key]: key === "next_weekday" ? "thursday" : 0 },
            });
          }}
        >
          <option value="none">None</option>
          <option value="fixed">Fixed date</option>
          <option value="days_from_activation">
            {start ? "Days from the request" : "Days from step start"}
          </option>
          <option value="next_weekday">Next weekday</option>
          {#if !start}<option value="days_before_deadline">
              Days before deadline (preview only)
            </option>{/if}
        </select>
      </label>
      {#if mode === "fixed"}
        <label class="block">
          Fixed date<input
            class={input}
            type="date"
            required
            max="9999-12-31"
            value={field.defaultDate ?? ""}
            onchange={(e) => patch({ default: e.currentTarget.value })}
          />
        </label>
      {:else if mode === "next_weekday"}
        <label class="block">
          Weekday<select
            class={input}
            value={rule?.[mode]}
            onchange={(e) =>
              patch({ "x-pw-default-date": { [mode]: e.currentTarget.value } })}
          >
            {#each weekdays as day}<option value={day}>
                {day[0].toUpperCase() + day.slice(1)}
              </option>{/each}
          </select>
        </label>
      {:else if mode === "days_from_activation" || mode === "days_before_deadline"}
        <label class="block">
          Calendar days<input
            class={input}
            type="number"
            required
            min={mode === "days_before_deadline" ? 0 : -365000}
            max="365000"
            value={Number(rule?.[mode])}
            aria-describedby="days-help"
            oninput={(e) => {
              if (e.currentTarget.validity.valid)
                patch({
                  "x-pw-default-date": {
                    [mode]: e.currentTarget.valueAsNumber,
                  },
                });
            }}
          />
        </label>
        <p id="days-help" class="text-muted">
          {mode === "days_before_deadline"
            ? "Zero means the deadline date."
            : "Use zero for the same day or a negative number for an earlier date."}
        </p>
      {/if}
    {:else if ["text", "textarea", "link"].includes(field.kind)}
      <label class="block">
        Maximum length
        <input
          class={input}
          type="number"
          min="1"
          required
          value={field.maxLength}
          onchange={(e) => {
            if (e.currentTarget.validity.valid)
              patch({ maxLength: e.currentTarget.valueAsNumber });
          }}
        />
      </label>
      {#if field.kind !== "link"}
        <p class="text-muted">
          Above 255 characters, the field shows several lines.
        </p>
      {/if}
    {:else if field.kind === "number"}
      {#each ["minimum", "maximum"] as bound}
        <label class="block">
          {bound === "minimum" ? "Minimum" : "Maximum"}
          <input
            class={input}
            type="number"
            step="any"
            value={String(property[bound] ?? "")}
            onchange={(e) =>
              patch({
                [bound]: e.currentTarget.value
                  ? e.currentTarget.valueAsNumber
                  : undefined,
              })}
          />
        </label>
      {/each}
    {:else if field.kind === "select"}
      <label class="block">
        Choices (one per line)
        <textarea
          class={input}
          value={field.options.map((o) => o.value).join("\n")}
          oninput={(e) => choices(e.currentTarget)}></textarea>
      </label>
    {:else if field.kind === "people"}
      <label class="block">
        Participant
        <select
          class={input}
          value={String(property["x-pw-people"])}
          onchange={(e) => patch({ "x-pw-people": e.currentTarget.value })}
        >
          {#each participants as name}<option>{name}</option>{/each}
        </select>
      </label>
      <label class="block">
        Maximum people (1 for a dropdown)
        <input
          class={input}
          type="number"
          min="1"
          required
          value={Number(property.maxItems)}
          onchange={(e) => {
            if (e.currentTarget.validity.valid)
              patch({ maxItems: e.currentTarget.valueAsNumber });
          }}
        />
      </label>
    {:else if field.kind === "person"}
      <label class="block">
        Choose from
        <select
          class={input}
          value={field.of}
          onchange={(e) => patch({ "x-pw-person": e.currentTarget.value })}
        >
          {#each pools as name}<option>{name}</option>{/each}
        </select>
      </label>
    {/if}
  {/key}
{/if}
