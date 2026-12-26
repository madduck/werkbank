<script lang="ts">
  import { t } from "#lib/i18n/i18n.svelte";
  import { matchingIcons } from "#lib/process-icon";
  import ProcessIcon from "#lib/ProcessIcon.svelte";

  let {
    value,
    onchange,
  }: { value: string | null; onchange: (name: string | null) => void } =
    $props();

  let query = $state("");
  const found = $derived(matchingIcons(query, 60));
  const button = (chosen: boolean) =>
    `flex min-h-11 min-w-11 items-center justify-center rounded-md border border-control ${
      chosen ? "bg-accent/15 font-medium text-fg" : "text-muted hover:text-fg"
    }`;
</script>

<div class="space-y-3">
  <label class="block">
    {t("designer.iconSearch")}
    <input
      type="search"
      class="mt-1 min-h-11 w-full rounded-md border border-control bg-surface px-2 text-fg"
      bind:value={query}
    />
  </label>
  <button
    type="button"
    aria-pressed={value === null}
    onclick={() => onchange(null)}
    class="{button(value === null)} px-3 text-sm"
  >
    {t("designer.iconNone")}
  </button>
  <div class="grid grid-cols-6 gap-1 sm:grid-cols-8">
    {#each found.shown as name (name)}
      <button
        type="button"
        aria-label={t("designer.iconPick", { name })}
        aria-pressed={value === name}
        title={name}
        onclick={() => onchange(name)}
        class={button(value === name)}
      >
        <ProcessIcon {name} />
      </button>
    {/each}
  </div>
  {#if found.total > found.shown.length}
    <p class="text-muted">
      {t("designer.iconMore", {
        shown: found.shown.length,
        total: found.total,
      })}
    </p>
  {/if}
</div>
