<script lang="ts">
  import { THEMES, theme, type ThemeId } from "./theme.svelte.js";
</script>

<select
  aria-label="Theme"
  class="rounded-md border border-border bg-surface px-2 py-1 text-sm text-fg"
  value={theme.current}
  onchange={(e) =>
    theme.set((e.currentTarget as HTMLSelectElement).value as ThemeId)}
>
  {#each THEMES as t (t.id)}
    <option value={t.id}>{t.label}</option>
  {/each}
</select>
