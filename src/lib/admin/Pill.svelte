<script lang="ts">
  let {
    label,
    note,
    onRemove,
    disabled = false
  }: {
    label: string;
    /** Shown after the label, for example "from sign-in". */
    note?: string;
    /** Omit for a read-only pill. */
    onRemove?: () => void;
    disabled?: boolean;
  } = $props();
</script>

<span class="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1 text-sm">
  <span>{label}</span>
  {#if note}<span class="text-muted">({note})</span>{/if}
  {#if onRemove}
    <button
      type="button"
      class="-my-2 -mr-2 min-h-11 min-w-11 rounded-full font-mono text-muted hover:text-fg disabled:opacity-50"
      aria-label={`Remove ${label}`}
      {disabled}
      onclick={onRemove}>[x]</button
    >
  {/if}
</span>
