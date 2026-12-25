<script lang="ts">
  import type { Field } from "#lib/forms/schema";
  import {
    editFields,
    kinds,
    newProperty,
    type Design,
    type Kind,
    type Property,
  } from "./form-design";

  let {
    schema,
    fields,
    participants,
    references,
    update,
  }: {
    schema: Design;
    fields: Field[];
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
    {#if field.kind === "text" || field.kind === "textarea"}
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
      <p class="text-muted">
        Above 255 characters, the field shows several lines.
      </p>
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
