<script lang="ts">
  let {
    label,
    note,
    onRemove,
    disabled = false,
  }: {
    label: string;
    /** Shown after the label, for example "from sign-in". */
    note?: string;
    /** Omit for a read-only pill. */
    onRemove?: () => void;
    disabled?: boolean;
  } = $props();
</script>

<span
  class={`inline-flex h-6 items-center gap-1 rounded-full border pl-2.5 text-xs ${onRemove ? "border-accent bg-accent/15 pr-1" : "border-border bg-surface pr-2.5"}`}
>
  <span>{label}</span>
  {#if note}<span class="text-muted">({note})</span>{/if}
  {#if onRemove}
    <button
      type="button"
      class="grid h-full w-5 shrink-0 place-items-center rounded-full text-muted hover:text-fg disabled:opacity-50"
      aria-label={`Remove ${label}`}
      title={`Remove ${label}`}
      {disabled}
      onclick={onRemove}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        class="size-3"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M18 6 6 18" />
        <path d="m6 6 12 12" />
      </svg>
    </button>
  {/if}
</span>
