<script lang="ts">
  import { TOAST_CHOICES, toastSettings } from "./toast.svelte.js";
</script>

<select
  aria-label="Toast duration"
  class="rounded-md border border-border bg-surface px-2 py-1 text-sm text-fg"
  value={toastSettings.seconds}
  onchange={(e) =>
    toastSettings.set(Number((e.currentTarget as HTMLSelectElement).value))}
>
  {#each TOAST_CHOICES as s (s)}
    <option value={s}>{s} s messages</option>
  {/each}
</select>
