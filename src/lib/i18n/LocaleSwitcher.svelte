<script lang="ts">
  import { chooseLocale } from "#lib/synced-settings";
  import {
    i18n,
    LOCALE_NAMES,
    LOCALES,
    t,
    type Locale,
  } from "./i18n.svelte.js";
</script>

<select
  aria-label={t("settings.language")}
  class="rounded-md border border-control bg-surface px-2 py-1 text-sm text-fg"
  value={i18n.override ?? ""}
  onchange={(e) => {
    const value = (e.currentTarget as HTMLSelectElement).value;
    chooseLocale(value === "" ? null : (value as Locale));
  }}
>
  <option value="">{t("settings.browserLanguage")}</option>
  {#each LOCALES as l (l)}
    <option value={l}>{LOCALE_NAMES[l]}</option>
  {/each}
</select>
