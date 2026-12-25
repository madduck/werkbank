<script lang="ts">
  import FormRenderer from "#lib/forms/FormRenderer.svelte";
  import { parseForm } from "#lib/forms/schema";

  let {
    label,
    source,
    apply,
  }: {
    label: string;
    source: string;
    apply: (text: string) => void;
  } = $props();

  let dialog: HTMLDialogElement;
  let draft = $state("");
  let reset = $state(0);
  const schema = $derived.by(() => {
    if (!draft.trim()) return null;
    try {
      return JSON.parse(draft) ?? false;
    } catch {
      return undefined;
    }
  });
  const preview = $derived(schema === undefined ? null : parseForm(schema));
  const pools = $derived(
    preview?.ok ? preview.fields.filter((f) => f.kind === "people") : [],
  );
  const candidates = $derived(
    Object.fromEntries(
      pools.map((f) => [
        f.name,
        [
          { id: "sample-1", display_name: "Alex" },
          { id: "sample-2", display_name: "Sam" },
        ],
      ]),
    ),
  );
  const button =
    "min-h-11 rounded-md border border-border px-3 disabled:opacity-60";

  function open() {
    draft = source;
    reset++;
    dialog.showModal();
  }
</script>

<button type="button" class={button} onclick={open}>
  Edit {label.toLowerCase()}…
</button>
<dialog
  bind:this={dialog}
  aria-labelledby="form-heading"
  class="m-auto w-[min(68rem,95vw)] rounded-lg border border-border bg-surface p-4 text-fg backdrop:bg-black/50"
>
  <h2 id="form-heading" class="mb-4 text-lg font-semibold">{label}</h2>
  <div class="grid gap-6 md:grid-cols-2">
    <div class="min-w-0 space-y-2">
      <label class="block font-medium" for="form-source">JSON Schema</label>
      <textarea
        id="form-source"
        class="w-full rounded-md border border-border bg-surface p-3 font-mono text-sm"
        rows="14"
        spellcheck="false"
        aria-describedby="form-help"
        bind:value={draft}></textarea>
      <p id="form-help" class="text-muted">
        Clear the JSON to remove the form.
      </p>
      {#if !preview}<p role="alert" class="text-danger">
          Fix the JSON syntax to see the preview.
        </p>{/if}
    </div>
    <section aria-label="Preview" class="min-w-0 space-y-4 wrap-anywhere">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-medium">Preview</h3>
        <button type="button" class={button} onclick={() => reset++}>
          Reset preview
        </button>
      </div>
      {#if preview?.ok}
        {#if !preview.fields.length}<p class="text-muted">
            No fields yet.
          </p>{/if}
        {#if pools.length}<p class="text-muted">
            The preview uses fictional people.
          </p>{/if}
        {#key [draft, reset]}
          {let values = $state<Record<string, unknown>>({})}
          <FormRenderer fields={preview.fields} bind:values {candidates} />
        {/key}
      {:else if preview}
        <p role="alert" class="text-danger">{preview.reason}</p>
      {/if}
    </section>
  </div>
  <div class="mt-5 flex justify-end gap-3">
    <button type="button" class={button} onclick={() => dialog.close()}>
      Cancel
    </button>
    <button
      type="button"
      class="{button} border-accent"
      disabled={!preview}
      onclick={() => {
        if (draft.trim() !== source) apply(draft.trim());
        dialog.close();
      }}
    >
      Apply
    </button>
  </div>
</dialog>
