<script lang="ts">
  import type { Person } from "#lib/api/types";
  import { t } from "#lib/i18n/i18n.svelte";
  import {
    describeFieldError,
    joinDateTime,
    personOptions,
    splitDateTime,
    type Field,
  } from "./schema";

  let {
    fields,
    values = $bindable({}),
    errors = {},
    disabled = false,
    candidates = {},
    zone,
  }: {
    fields: Field[];
    values: Record<string, unknown>;
    errors?: Record<string, string>;
    disabled?: boolean;
    /** People who may be named, keyed by field name, from the task or the definition. */
    candidates?: Record<string, Person[]>;
    /** The time zone of the process, which every time in the form is in. */
    zone?: string | null;
  } = $props();

  const chosen = (name: string): string[] =>
    Array.isArray(values[name]) ? (values[name] as string[]) : [];
  const toggle = (name: string, id: string, on: boolean) => {
    values[name] = on
      ? [...chosen(name).filter((x) => x !== id), id]
      : chosen(name).filter((x) => x !== id);
  };

  const control =
    "min-h-11 w-full rounded-md border border-control bg-surface px-3 py-2 text-fg disabled:opacity-60";
  // A page can show several forms with the same field names.
  const uid = $props.id();
  const idFor = (name: string) => `${uid}-${name.replace(/[^\w-]/g, "_")}`;
  const helpFor = (name: string) => `${idFor(name)}-help`;
  const zoneFor = (name: string) => `${idFor(name)}-zone`;
  const showsZone = (f: Field) =>
    Boolean(zone) && (f.ask === "time" || f.ask === "both");
  const errorFor = (name: string) => `${idFor(name)}-error`;
  const text = (value: unknown) =>
    value === undefined || value === null ? "" : String(value);

  const main = $derived(fields.filter((f) => !f.internal));
  const internals = $derived(fields.filter((f) => f.internal));
  // Refused fields in the folded section must show, or the refusal has no visible cause.
  let internalsOpen = $state(false);
  $effect(() => {
    if (internals.some((f) => errors[f.name])) internalsOpen = true;
  });
</script>

{#snippet input(f: Field)}
  {let described = $derived(
    [
      f.description ? helpFor(f.name) : "",
      showsZone(f) ? zoneFor(f.name) : "",
      errors[f.name] ? errorFor(f.name) : "",
    ]
      .filter(Boolean)
      .join(" "),
  )}
  {let invalid = $derived(errors[f.name] ? true : undefined)}
  <div class="space-y-1">
    {#if f.kind === "checkbox"}
      <label class="flex min-h-11 items-center gap-2">
        <input
          id={idFor(f.name)}
          type="checkbox"
          class="h-4 w-4 accent-accent"
          checked={values[f.name] === true}
          disabled={disabled || f.readOnly}
          aria-describedby={described || undefined}
          aria-invalid={invalid}
          onchange={(e) =>
            (values[f.name] = (e.currentTarget as HTMLInputElement).checked)}
        />
        <span class="text-sm font-medium">
          {f.label}
        </span>
      </label>
    {:else if f.kind === "people" && !f.single}
      <fieldset class="space-y-1" aria-describedby={described || undefined}>
        <legend class="text-sm font-medium">
          {f.label}{#if f.required}<span class="text-danger" aria-hidden="true">
              *
            </span><span class="sr-only">({t("form.required")})</span>{/if}
        </legend>
        {#each personOptions(candidates[f.name] ?? []) as o (o.value)}
          <label class="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              class="h-4 w-4 accent-accent"
              value={o.value}
              checked={chosen(f.name).includes(o.value)}
              aria-invalid={invalid}
              {disabled}
              onchange={(e) =>
                toggle(
                  f.name,
                  o.value,
                  (e.currentTarget as HTMLInputElement).checked,
                )}
            />
            <span class="text-sm">{o.label}</span>
          </label>
        {/each}
      </fieldset>
    {:else if f.ask === "both"}
      {let parts = $derived(splitDateTime(values[f.name]))}
      <!-- One part alone is no answer. The browser asks for the other, unless it is a suggestion. -->
      {let needed = $derived(
        f.required ||
          (text(values[f.name]) !== "" && values[f.name] !== f.suggestion),
      )}
      <fieldset aria-describedby={described || undefined}>
        <legend class="text-sm font-medium">
          {f.label}{#if f.required}<span class="text-danger" aria-hidden="true">
              *
            </span><span class="sr-only">({t("form.required")})</span>{/if}
        </legend>
        <div class="flex flex-wrap gap-3">
          <label class="min-w-36 flex-1 text-sm">
            {t("form.date")}
            <input
              id={idFor(f.name)}
              class={control}
              type="date"
              max="9999-12-31"
              required={needed}
              disabled={disabled || f.readOnly}
              aria-invalid={invalid}
              value={parts[0]}
              oninput={(e) =>
                (values[f.name] = joinDateTime(
                  e.currentTarget.value,
                  parts[1],
                ))}
            />
          </label>
          <label class="min-w-28 flex-1 text-sm">
            {t("form.time")}
            <input
              class={control}
              type="time"
              required={needed}
              disabled={disabled || f.readOnly}
              aria-invalid={invalid}
              value={parts[1]}
              oninput={(e) =>
                (values[f.name] = joinDateTime(
                  parts[0],
                  e.currentTarget.value,
                ))}
            />
          </label>
        </div>
      </fieldset>
    {:else}
      <label for={idFor(f.name)} class="block text-sm font-medium">
        {f.label}{#if f.required}<span class="text-danger" aria-hidden="true">
            *
          </span>{/if}
      </label>

      {#if f.kind === "textarea"}
        <textarea
          id={idFor(f.name)}
          class={control}
          rows="5"
          required={f.required}
          maxlength={f.maxLength}
          disabled={disabled || f.readOnly}
          aria-describedby={described || undefined}
          aria-invalid={invalid}
          value={text(values[f.name])}
          oninput={(e) =>
            (values[f.name] = (e.currentTarget as HTMLTextAreaElement).value)}
        ></textarea>
      {:else if f.kind === "people"}
        <select
          id={idFor(f.name)}
          class={control}
          required={f.required}
          {disabled}
          aria-describedby={described || undefined}
          aria-invalid={invalid}
          value={chosen(f.name)[0] ?? ""}
          onchange={(e) => {
            const id = (e.currentTarget as HTMLSelectElement).value;
            values[f.name] = id ? [id] : [];
          }}
        >
          <option value="">{t("common.choose")}</option>
          {#each personOptions(candidates[f.name] ?? []) as o (o.value)}
            <option value={o.value}>{o.label}</option>
          {/each}
        </select>
      {:else if f.kind === "select" || f.kind === "person"}
        <select
          id={idFor(f.name)}
          class={control}
          required={f.required}
          disabled={disabled || f.readOnly}
          aria-describedby={described || undefined}
          aria-invalid={invalid}
          value={text(values[f.name])}
          onchange={(e) =>
            (values[f.name] = (e.currentTarget as HTMLSelectElement).value)}
        >
          <option value="">{t("common.choose")}</option>
          {#each f.kind === "person" ? personOptions(candidates[f.of ?? ""] ?? [], values[f.of ?? ""]) : f.options as o (o.value)}
            <option value={o.value}>{o.label}</option>
          {/each}
        </select>
      {:else}
        <input
          id={idFor(f.name)}
          class={control}
          type={f.kind === "number"
            ? "number"
            : f.kind === "date"
              ? f.ask === "time"
                ? "time"
                : "date"
              : f.kind === "link"
                ? "url"
                : "text"}
          step={f.kind === "number" ? (f.integer ? 1 : "any") : undefined}
          min={f.minimum}
          max={f.maximum}
          maxlength={f.maxLength}
          required={f.required}
          disabled={disabled || f.readOnly}
          aria-describedby={described || undefined}
          aria-invalid={invalid}
          value={text(values[f.name])}
          oninput={(e) =>
            (values[f.name] = (e.currentTarget as HTMLInputElement).value)}
        />
      {/if}
    {/if}

    {#if f.description}<p id={helpFor(f.name)} class="text-sm text-muted">
        {f.description}
      </p>{/if}
    {#if showsZone(f)}<p id={zoneFor(f.name)} class="text-sm text-muted">
        {t("form.zone", { zone: zone ?? "" })}
      </p>{/if}
    {#if errors[f.name]}
      <p id={errorFor(f.name)} class="text-sm text-danger" role="alert">
        {describeFieldError(errors[f.name], f.kind)}
      </p>
    {/if}
  </div>
{/snippet}

{#each main as f (f.name)}
  {@render input(f)}
{/each}
{#if internals.length}
  <details
    class="rounded-md border border-border p-3"
    bind:open={internalsOpen}
    oninvalidcapture={(e) => (e.currentTarget.open = true)}
  >
    <summary class="flex min-h-11 cursor-pointer items-center font-medium">
      {t("form.internals")}
    </summary>
    <div class="space-y-6 pt-3">
      {#each internals as f (f.name)}
        {@render input(f)}
      {/each}
    </div>
  </details>
{/if}
