<script lang="ts">
  import { parseForm, type Ask, type Field } from "#lib/forms/schema";
  import { i18n, t } from "#lib/i18n/i18n.svelte";
  import {
    dateProperty,
    editFields,
    kinds,
    newProperty,
    readDateParts,
    weekdays,
    writeDateParts,
    type DateParts,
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
  // Changes that the default does not fit. They wait here until it does, because a form with an
  // unfit default is unsupported and would close the designer.
  let pending = $state<Property>({});
  const shown = $derived({ ...property, ...pending });
  const unfit = $derived(Object.keys(pending).length > 0);
  let defaultControl = $state<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >();
  $effect(() =>
    defaultControl?.setCustomValidity(
      unfit ? t("designer.field.defaultUnfit") : "",
    ),
  );
  const parts = $derived<DateParts>(
    field?.ask ? readDateParts(field.ask, property) : {},
  );
  const rule = $derived(typeof parts.day === "object" ? parts.day : undefined);
  const mode = $derived(
    rule ? Object.keys(rule)[0] : parts.day !== undefined ? "fixed" : "none",
  );
  const linked = $derived(field && references.includes(field.name));
  const extra = $derived.by(() => {
    if (!field) return false;
    const template = newProperty(
      field.integer ? "integer" : field.kind,
      "",
      "",
    );
    const known = ["title", "description", "x-pw-internal"];
    if (!["people", "person"].includes(field.kind))
      known.push("default", "x-pw-read-only");
    if (field.kind === "date")
      known.push("x-pw-default-date", "x-pw-default-time");
    return (
      Object.keys(property).some(
        (key) => !known.includes(key) && !Object.hasOwn(template, key),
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
    "min-h-11 rounded-md border border-control px-3 disabled:opacity-50";
  const input =
    "block w-full min-h-11 rounded-md border border-control bg-surface px-2 text-fg";

  /** The name of a day in the current language. 0 is Sunday, as 1 January 2023 was. */
  const weekdayName = (day: number) =>
    new Intl.DateTimeFormat(i18n.current, {
      weekday: "long",
      timeZone: "UTC",
    }).format(Date.UTC(2023, 0, 1 + day));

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
    pending = {};
    const next = editFields(schema, index, action);
    if (action === "remove")
      index = Math.max(0, Math.min(index, fields.length - 2));
    else index += action === "up" ? -1 : 1;
    update(next);
  }

  function replace(next: Property) {
    // A read-only field is fixed to its static default, so it goes with that default.
    if (next.default === undefined || next.default === "")
      delete next["x-pw-read-only"];
    update({
      ...schema,
      properties: { ...schema.properties, [field.name]: next },
    });
  }

  function patch(changes: Property) {
    replace({ ...property, ...changes });
  }

  const patchParts = (changes: DateParts) =>
    patch(writeDateParts(field.ask!, { ...parts, ...changes }));

  /** Changes what a date field asks for. It keeps the suggestion for a part that stays. */
  const setAsk = (ask: Ask) =>
    patch({ ...dateProperty(ask), ...writeDateParts(ask, parts) });

  /** Changes the default, or a limit on it. */
  function patchDefault(changes: Property) {
    const next = { ...pending, ...changes };
    const { ok } = parseForm({
      type: "object",
      properties: { [field.name]: { ...property, ...next } },
    });
    pending = ok ? {} : next;
    if (ok) patch(next);
  }

  function rename(input: HTMLInputElement) {
    const name = input.value.trim();
    const invalid =
      !name ||
      /^\d+$/.test(name) ||
      (name !== field.name && Object.hasOwn(schema.properties, name));
    input.setCustomValidity(invalid ? t("designer.field.nameInvalid") : "");
    if (!invalid) update(editFields(schema, index, "rename", name));
  }

  function choices(input: HTMLTextAreaElement) {
    const options = input.value.split("\n");
    const invalid =
      options.some((o) => !o.trim()) ||
      new Set(options).size !== options.length;
    input.setCustomValidity(invalid ? t("designer.field.choicesInvalid") : "");
    if (!invalid)
      patchDefault({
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
    {t("designer.field.add")}
  </button>
  {#if field}
    <button type="button" class={button} onclick={() => change("duplicate")}>
      {t("designer.field.duplicate")}
    </button>
    <button
      type="button"
      class={button}
      disabled={linked || used}
      onclick={() => change("remove")}
    >
      {t("common.remove")}
    </button>
  {/if}
</div>
{#if field}
  <label class="block">
    {t("designer.field")}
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
          {i + 1}. {f.name} · {t(kinds[f.integer ? "integer" : f.kind])}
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
      {t("designer.field.up")}
    </button>
    <button
      type="button"
      class={button}
      disabled={index === fields.length - 1}
      onclick={() => change("down")}
    >
      {t("designer.field.down")}
    </button>
  </div>
  {#key `${index}:${fields.length}`}
    {#if linked}<p class="text-muted">
        {t("designer.field.linked")}
      </p>{/if}
    {#if used}<p class="text-muted">
        {t("designer.field.used")}
      </p>{/if}
    <label class="block">
      {t("designer.field.name")}
      <input
        class={input}
        disabled={linked}
        value={field.name}
        onchange={(e) => rename(e.currentTarget)}
      />
    </label>
    <label class="block">
      {t("designer.field.label")}
      <input
        class={input}
        value={String(property.title ?? "")}
        oninput={(e) => patch({ title: e.currentTarget.value || undefined })}
      />
    </label>
    <label class="block">
      {t("designer.field.description")}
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
      />
      {t("designer.field.required")}
    </label>
    {#if extra}<p class="text-muted">
        {t("designer.field.extra")}
      </p>{/if}
    <label class="block">
      {t("designer.field.type")}
      <select
        class={input}
        value={field.integer ? "integer" : field.kind}
        disabled={linked || used || extra}
        onchange={(e) => {
          pending = {};
          replace({
            title: property.title,
            description: property.description,
            "x-pw-internal": property["x-pw-internal"],
            ...newProperty(
              e.currentTarget.value as Kind,
              participants[0],
              pools.find((name) => name !== field.name) ?? "",
            ),
          });
        }}
      >
        {#each Object.entries(kinds) as [kind, title]}
          <option
            value={kind}
            disabled={(kind === "people" && !participants.length) ||
              (kind === "person" && !pools.some((name) => name !== field.name))}
          >
            {t(title)}
          </option>
        {/each}
      </select>
    </label>
    {#if field.kind !== "date" && field.kind !== "people" && field.kind !== "person"}
      <label class="block">
        {t("designer.field.defaultValue")}
        {#if field.kind === "checkbox"}
          <select
            class={input}
            value={property.default === undefined
              ? ""
              : String(property.default)}
            onchange={(e) => {
              const value = e.currentTarget.value;
              patch({ default: value === "" ? undefined : value === "true" });
            }}
          >
            <option value="">{t("designer.field.none")}</option>
            <option value="true">{t("designer.field.checked")}</option>
            <option value="false">{t("designer.field.unchecked")}</option>
          </select>
        {:else if field.kind === "select"}
          <select
            bind:this={defaultControl}
            class={input}
            value={String(shown.default ?? "")}
            aria-invalid={unfit || undefined}
            aria-describedby={unfit ? "default-error" : undefined}
            onchange={(e) =>
              patchDefault({ default: e.currentTarget.value || undefined })}
          >
            <option value="">{t("designer.field.none")}</option>
            {#each shown.enum as string[] as choice}
              <option>{choice}</option>
            {/each}
          </select>
        {:else if field.kind === "number"}
          <input
            bind:this={defaultControl}
            class={input}
            type="number"
            step={field.integer ? 1 : "any"}
            value={String(shown.default ?? "")}
            aria-invalid={unfit || undefined}
            aria-describedby={unfit ? "default-error" : undefined}
            onchange={(e) => {
              if (!e.currentTarget.validity.badInput)
                patchDefault({
                  default: e.currentTarget.value
                    ? e.currentTarget.valueAsNumber
                    : undefined,
                });
            }}
          />
        {:else if field.kind === "textarea"}
          <textarea
            bind:this={defaultControl}
            class={input}
            value={String(shown.default ?? "")}
            aria-invalid={unfit || undefined}
            aria-describedby={unfit ? "default-error" : undefined}
            oninput={(e) =>
              patchDefault({ default: e.currentTarget.value || undefined })}
          ></textarea>
        {:else}
          <input
            bind:this={defaultControl}
            class={input}
            value={String(shown.default ?? "")}
            aria-invalid={unfit || undefined}
            aria-describedby={unfit ? "default-error" : undefined}
            oninput={(e) =>
              patchDefault({ default: e.currentTarget.value || undefined })}
          />
        {/if}
      </label>
      {#if unfit}<p id="default-error" role="alert" class="text-danger">
          {t("designer.field.defaultUnfit")}
        </p>{/if}
    {/if}
    {#if field.kind === "date"}
      <label class="block">
        {t("designer.field.ask")}
        <select
          class={input}
          value={field.ask}
          onchange={(e) => setAsk(e.currentTarget.value as Ask)}
        >
          <option value="date">{t("designer.field.askDate")}</option>
          <option value="time">{t("designer.field.askTime")}</option>
          <option value="both">{t("designer.field.askBoth")}</option>
        </select>
      </label>
    {/if}
    {#if field.kind === "date" && field.ask !== "time"}
      <label class="block">
        {t("designer.field.suggested")}
        <select
          class={input}
          value={mode}
          onchange={(e) => {
            const key = e.currentTarget.value;
            patchParts({
              day:
                key === "none"
                  ? undefined
                  : key === "fixed"
                    ? ""
                    : { [key]: key === "next_weekday" ? "thursday" : 0 },
            });
          }}
        >
          <option value="none">{t("designer.field.none")}</option>
          <option value="fixed">{t("designer.field.fixed")}</option>
          <option value="days_from_activation">
            {start
              ? t("designer.field.daysRequest")
              : t("designer.field.daysStart")}
          </option>
          <option value="next_weekday">
            {t("designer.field.nextWeekday")}
          </option>
          {#if !start}<option value="days_before_deadline">
              {t("designer.field.beforeDue")}
            </option>{/if}
        </select>
      </label>
      {#if mode === "fixed"}
        <label class="block">
          {t("designer.field.fixed")}<input
            class={input}
            type="date"
            required
            max="9999-12-31"
            value={parts.day}
            onchange={(e) => patchParts({ day: e.currentTarget.value })}
          />
        </label>
      {:else if mode === "next_weekday"}
        <label class="block">
          {t("designer.field.weekday")}<select
            class={input}
            value={rule?.[mode]}
            onchange={(e) =>
              patchParts({ day: { [mode]: e.currentTarget.value } })}
          >
            {#each weekdays as day, n}<option value={day}>
                {weekdayName(n)}
              </option>{/each}
          </select>
        </label>
      {:else if mode === "days_from_activation" || mode === "days_before_deadline"}
        <label class="block">
          {t("designer.field.days")}<input
            class={input}
            type="number"
            required
            min={mode === "days_before_deadline" ? 0 : -365000}
            max="365000"
            value={Number(rule?.[mode])}
            aria-describedby="days-help"
            oninput={(e) => {
              if (e.currentTarget.validity.valid)
                patchParts({ day: { [mode]: e.currentTarget.valueAsNumber } });
            }}
          />
        </label>
        <p id="days-help" class="text-muted">
          {mode === "days_before_deadline"
            ? t("designer.field.zeroDue")
            : t("designer.field.zeroDay")}
        </p>
      {/if}
    {:else if ["text", "textarea", "link"].includes(field.kind)}
      <label class="block">
        {t("designer.field.maxLength")}
        <input
          class={input}
          type="number"
          min="1"
          required
          value={Number(shown.maxLength)}
          onchange={(e) => {
            if (e.currentTarget.validity.valid)
              patchDefault({ maxLength: e.currentTarget.valueAsNumber });
          }}
        />
      </label>
      {#if field.kind !== "link"}
        <p class="text-muted">
          {t("designer.field.several")}
        </p>
      {/if}
    {:else if field.kind === "number"}
      {#each ["minimum", "maximum"] as bound}
        <label class="block">
          {bound === "minimum"
            ? t("designer.field.minimum")
            : t("designer.field.maximum")}
          <input
            class={input}
            type="number"
            step="any"
            value={String(shown[bound] ?? "")}
            onchange={(e) =>
              patchDefault({
                [bound]: e.currentTarget.value
                  ? e.currentTarget.valueAsNumber
                  : undefined,
              })}
          />
        </label>
      {/each}
    {:else if field.kind === "select"}
      <label class="block">
        {t("designer.field.choices")}
        <textarea
          class={input}
          value={(shown.enum as string[]).join("\n")}
          oninput={(e) => choices(e.currentTarget)}></textarea>
      </label>
    {:else if field.kind === "people"}
      <label class="block">
        {t("designer.field.participant")}
        <select
          class={input}
          value={String(property["x-pw-people"])}
          onchange={(e) => patch({ "x-pw-people": e.currentTarget.value })}
        >
          {#each participants as name}<option>{name}</option>{/each}
        </select>
      </label>
      <label class="block">
        {t("designer.field.maxPeople")}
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
        {t("designer.field.chooseFrom")}
        <select
          class={input}
          value={field.of}
          onchange={(e) => patch({ "x-pw-person": e.currentTarget.value })}
        >
          {#each pools as name}<option>{name}</option>{/each}
        </select>
      </label>
    {/if}
    {#if field.kind === "date" && field.ask !== "date"}
      <label class="block">
        {t("designer.field.suggestedTime")}
        <input
          class={input}
          type="time"
          value={parts.time ?? ""}
          onchange={(e) =>
            patchParts({ time: e.currentTarget.value || undefined })}
        />
      </label>
    {/if}
    {#if field.kind !== "people" && field.kind !== "person"}
      <label class="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          checked={property["x-pw-read-only"] === true}
          disabled={property.default === undefined || property.default === ""}
          onchange={(e) =>
            patch({ "x-pw-read-only": e.currentTarget.checked || undefined })}
        />
        {t("designer.field.readOnly")}
      </label>
    {/if}
    <label class="flex min-h-11 items-center gap-2">
      <input
        type="checkbox"
        checked={property["x-pw-internal"] === true}
        onchange={(e) =>
          patch({ "x-pw-internal": e.currentTarget.checked || undefined })}
      />
      {t("designer.field.internal")}
    </label>
  {/key}
{/if}
