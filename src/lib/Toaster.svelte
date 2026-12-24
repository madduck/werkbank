<script lang="ts">
  import { dismissToast, toasts } from './toast.svelte';
</script>

<div
  role="status"
  aria-live="polite"
  class="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-stretch gap-2 sm:inset-x-auto sm:right-4 sm:max-w-sm"
>
  {#each toasts as t (t.id)}
    <div class="pointer-events-auto flex items-start justify-between gap-3 rounded-md border border-border bg-surface px-3 py-2 text-fg shadow-lg">
      <p class="py-2">{t.message}</p>
      <button type="button" onclick={() => dismissToast(t.id)} aria-label="Dismiss" class="min-h-11 min-w-11 text-lg leading-none text-muted">×</button>
    </div>
  {/each}
</div>
