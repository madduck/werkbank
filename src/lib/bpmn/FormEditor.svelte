<script lang="ts">
  import FormRenderer from "#lib/forms/FormRenderer.svelte";
  import {
    initialValues,
    joinDateTime,
    parseForm,
    type Field,
  } from "#lib/forms/schema";
  import FormDesigner from "./FormDesigner.svelte";
  import { t } from "#lib/i18n/i18n.svelte";
  import { canDesign, previewDate } from "./form-design";

  let {
    label,
    start,
    zone,
    due,
    source,
    participants,
    references,
    apply,
  }: {
    label: string;
    start: boolean;
    zone?: string;
    /** Whether the step has a due date, so a date can count back from it. */
    due: boolean;
    source: string;
    participants: string[];
    references: string[];
    apply: (text: string) => void;
  } = $props();

  const SAMPLE_PEOPLE = [
    { id: "sample-1", display_name: "Alex" },
    { id: "sample-2", display_name: "Sam" },
  ];

  let dialog: HTMLDialogElement;
  let draft = $state("");
  let reset = $state(0);
  let visual = $state(true);
  let controls: HTMLFormElement;
  let active = $state(false);
  const schema = $derived.by(() => {
    if (!draft.trim()) return null;
    try {
      return JSON.parse(draft) ?? false;
    } catch {
      return undefined;
    }
  });
  const preview = $derived(schema === undefined ? null : parseForm(schema));
  const design = $derived(schema ?? { type: "object", properties: {} });
  let anchor = $state("");
  let deadline = $state("");
  const relative = $derived(
    preview?.ok
      ? preview.fields.filter(
          (f) =>
            f.kind === "date" &&
            design.properties[f.name]["x-pw-default-date"] != null &&
            typeof design.properties[f.name]["x-pw-default-date"] === "object",
        )
      : [],
  );
  const needsZone = $derived(
    relative.length > 0 ||
      (preview?.ok &&
        preview.fields.some((f) => f.ask === "time" || f.ask === "both")),
  );
  const needsDeadline = $derived(
    relative.some((f) =>
      Object.hasOwn(
        design.properties[f.name]["x-pw-default-date"],
        "days_before_deadline",
      ),
    ),
  );
  function suggestions() {
    const values = preview ? initialValues(preview) : {};
    for (const f of relative) {
      const property = design.properties[f.name];
      const day = previewDate(property["x-pw-default-date"], anchor, deadline);
      values[f.name] =
        f.ask === "both"
          ? joinDateTime(day ?? "", property["x-pw-default-time"] ?? "")
          : day;
    }
    return values;
  }
  const editable = $derived(preview?.ok && canDesign(design, preview.fields));
  const lost = $derived(
    references.filter(
      (name) => name && !Object.hasOwn(design.properties ?? {}, name),
    ),
  );
  const pools = $derived(
    preview?.ok ? preview.fields.filter((f) => f.kind === "people") : [],
  );
  /** Fictional people for each people field, so a preview never shows a real name. */
  const samples = (fields: Field[]) =>
    Object.fromEntries(
      fields
        .filter((f) => f.kind === "people")
        .map((f) => [f.name, SAMPLE_PEOPLE]),
    );
  /** The form as saved, for the read-only preview. */
  const stored = $derived.by(() => {
    if (!source.trim()) return null;
    try {
      return parseForm(JSON.parse(source) ?? false);
    } catch {
      return null;
    }
  });
  const button =
    "min-h-11 rounded-md border border-control px-3 disabled:opacity-60";

  function open() {
    anchor = new Date().toISOString().slice(0, 10);
    deadline = "";
    draft = source;
    active = true;
    visual = !!editable;
    reset++;
    dialog.showModal();
  }
</script>

<section class="space-y-3">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <h3 class="font-medium">{label}</h3>
    <button type="button" class={button} onclick={open}>
      {start ? t("designer.form.editStart") : t("designer.form.edit")}
    </button>
  </div>
  {#if stored?.ok}
    {#if stored.fields.some((f) => f.kind === "people")}<p class="text-muted">
        {t("designer.form.fictional")}
      </p>{/if}
    <FormRenderer
      fields={stored.fields}
      values={initialValues(stored)}
      candidates={samples(stored.fields)}
      {zone}
      disabled
    />
  {:else if stored}
    <p role="alert" class="text-danger">{stored.reason}</p>
  {/if}
</section>
<dialog
  bind:this={dialog}
  onclose={() => {
    active = false;
    draft = "";
  }}
  aria-labelledby="form-heading"
  class="m-auto w-[min(68rem,95vw)] rounded-lg border border-border bg-surface p-4 text-fg backdrop:bg-black/50"
>
  <h2 id="form-heading" class="mb-4 text-lg font-semibold">{label}</h2>
  <div class="grid gap-6 md:grid-cols-2">
    <form
      bind:this={controls}
      class="min-w-0 space-y-3"
      onsubmit={(e) => e.preventDefault()}
    >
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="{button} aria-pressed:border-accent aria-pressed:font-bold"
          aria-pressed={visual}
          disabled={!editable}
          onclick={() => (visual = true)}
        >
          {t("designer.form.designer")}
        </button>
        <button
          type="button"
          class="{button} aria-pressed:border-accent aria-pressed:font-bold"
          aria-pressed={!visual}
          onclick={() => {
            if (controls.reportValidity()) visual = false;
          }}
        >
          {t("designer.form.json")}
        </button>
      </div>
      {#if active && visual && preview?.ok && editable}
        <FormDesigner
          schema={design}
          {start}
          fields={preview.fields}
          {participants}
          {references}
          update={(next) => (draft = JSON.stringify(next, null, 2))}
        />
      {:else}
        {#if preview && !editable}<p class="text-muted">
            {t("designer.form.jsonOnly")}
          </p>{/if}
        <label class="block font-medium" for="form-source">
          {t("designer.form.json")}
        </label>
        <textarea
          id="form-source"
          class="w-full rounded-md border border-control bg-surface p-3 font-mono text-sm"
          rows="14"
          spellcheck="false"
          aria-describedby={preview ? "form-help" : "form-help form-error"}
          aria-invalid={!preview}
          bind:value={draft}></textarea>
        <p id="form-help" class="text-muted">
          {t("designer.form.clear")}
        </p>
        {#if !preview}<p id="form-error" role="alert" class="text-danger">
            {t("designer.form.syntax")}
          </p>{/if}
      {/if}
      {#if preview && lost.length}<p
          role="alert"
          class="text-danger wrap-anywhere"
        >
          {t("designer.form.lost", { names: lost.join(", ") })}
        </p>{/if}
    </form>
    <section
      aria-label={t("designer.form.preview")}
      class="min-w-0 space-y-4 wrap-anywhere"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-medium">{t("designer.form.preview")}</h3>
        <button type="button" class={button} onclick={() => reset++}>
          {t("designer.form.resetPreview")}
        </button>
      </div>
      {#if preview?.ok}
        {#if !preview.fields.length}<p class="text-muted">
            {t("designer.form.noFields")}
          </p>{/if}
        {#if pools.length}<p class="text-muted">
            {t("designer.form.fictional")}
          </p>{/if}
        {#if needsZone && !zone}<p class="text-muted">
            {t("designer.form.setZone")}
          </p>{/if}
        {#if relative.length}
          <label class="block">
            {start
              ? t("designer.form.sampleRequest")
              : t("designer.form.sampleStart")}
            {zone ?? ""}
            <input
              class="{button} block w-full bg-surface"
              type="date"
              bind:value={anchor}
            />
          </label>
        {/if}
        {#if needsDeadline}
          <label class="block">
            {t("designer.form.sampleDue")}<input
              class="{button} block w-full bg-surface"
              type="date"
              bind:value={deadline}
            />
          </label>
          {#if !due}<p role="alert" class="text-danger">
              {t("designer.form.noDue")}
            </p>{/if}
        {/if}
        {#key [draft, reset, anchor, deadline]}
          {let values = $state(suggestions())}
          <FormRenderer
            fields={preview.fields}
            bind:values
            candidates={samples(preview.fields)}
            {zone}
          />
        {/key}
      {:else if preview}
        <p role="alert" class="text-danger">{preview.reason}</p>
      {/if}
    </section>
  </div>
  <div class="mt-5 flex justify-end gap-3">
    <button type="button" class={button} onclick={() => dialog.close()}>
      {t("common.cancel")}
    </button>
    <button
      type="button"
      class="{button} border-accent!"
      disabled={!preview || (needsDeadline && !due)}
      onclick={() => {
        if (!controls.reportValidity()) return;
        if (draft.trim() !== source) apply(draft.trim());
        dialog.close();
      }}
    >
      {t("designer.form.apply")}
    </button>
  </div>
</dialog>
