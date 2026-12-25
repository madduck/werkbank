<script lang="ts">
  import { t } from "#lib/i18n/i18n.svelte";
  import {
    SIDE_PANEL_MODES,
    sidePanel,
    type SidePanelMode,
  } from "./side-panel.svelte.js";
</script>

<select
  aria-label={t("settings.sidePanel")}
  class="rounded-md border border-border bg-surface px-2 py-1 text-sm text-fg"
  value={sidePanel.mode}
  onchange={(e) =>
    sidePanel.set(
      (e.currentTarget as HTMLSelectElement).value as SidePanelMode,
    )}
>
  {#each SIDE_PANEL_MODES as m (m.id)}
    <option value={m.id}>{t(m.labelKey)}</option>
  {/each}
</select>
