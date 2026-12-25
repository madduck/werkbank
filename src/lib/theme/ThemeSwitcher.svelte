<script lang="ts">
  import { t } from "#lib/i18n/i18n.svelte";
  import { chooseTheme } from "#lib/synced-settings";
  import { THEMES, theme, type ThemeId } from "./theme.svelte.js";
</script>

<select
  aria-label={t("settings.theme")}
  class="rounded-md border border-control bg-surface px-2 py-1 text-sm text-fg"
  value={theme.current}
  onchange={(e) =>
    chooseTheme((e.currentTarget as HTMLSelectElement).value as ThemeId)}
>
  {#each THEMES as option (option.id)}
    <option value={option.id}>{t(option.labelKey)}</option>
  {/each}
</select>
