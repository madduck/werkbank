<script lang="ts">
  import { t } from "#lib/i18n/i18n.svelte";
  import { chooseToastSeconds } from "#lib/synced-settings";
  import { TOAST_CHOICES, toastSettings } from "./toast.svelte.js";
</script>

<select
  aria-label={t("settings.toastDuration")}
  class="rounded-md border border-control bg-surface px-2 py-1 text-sm text-fg"
  value={toastSettings.seconds}
  onchange={(e) =>
    chooseToastSeconds(Number((e.currentTarget as HTMLSelectElement).value))}
>
  {#each TOAST_CHOICES as s (s)}
    <option value={s}>{t("settings.toastSeconds", { seconds: s })}</option>
  {/each}
</select>
