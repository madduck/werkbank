<script lang="ts">
  import { t } from "#lib/i18n/i18n.svelte";
  import { blankValue, keepsStored, type DraftValue } from "#lib/webhooks";

  let {
    items = $bindable(),
    kind,
    moved,
  }: {
    items: DraftValue[];
    kind: "header" | "query";
    /** The address has another host, so stored secrets must be entered again. */
    moved: boolean;
  } = $props();

  const control =
    "min-h-11 w-full rounded-md border border-control bg-surface px-3 text-fg";
</script>

<fieldset class="space-y-3">
  <legend class="mb-1 text-sm font-medium">
    {t(`webhooks.${kind}.title`)}
  </legend>
  {#each items as item, i (item)}
    {const keeps = $derived(keepsStored(item, moved))}
    <div
      class="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end"
      role="group"
      aria-label={t(`webhooks.${kind}.nth`, { number: i + 1 })}
    >
      <label class="text-sm">
        {t("webhooks.form.name")}
        <input
          class={control}
          bind:value={item.name}
          required
          maxlength="128"
          autocomplete="off"
        />
      </label>
      <label class="text-sm">
        {t("webhooks.form.value")}
        <input
          class={control}
          type={item.secret ? "password" : "text"}
          bind:value={item.value}
          required={!keeps}
          maxlength="4096"
          placeholder={keeps ? t("webhooks.form.stored") : ""}
          autocomplete="off"
        />
      </label>
      <label class="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" bind:checked={item.secret} />
        {t("webhooks.form.secret")}
      </label>
      <button
        type="button"
        class="min-h-11 rounded-md border border-control px-3 text-sm"
        aria-label={t(`webhooks.${kind}.remove`, { name: item.name || i + 1 })}
        onclick={() => (items = items.filter((other) => other !== item))}
      >
        {t("common.remove")}
      </button>
    </div>
  {/each}
  <button
    type="button"
    class="min-h-11 rounded-md border border-control px-3 text-sm"
    onclick={() => (items = [...items, blankValue()])}
  >
    {t(`webhooks.${kind}.add`)}
  </button>
</fieldset>
