<script lang="ts">
  let {
    label,
    note,
  }: {
    label: string;
    /** Shown after the label, for example "from sign-in". */
    note?: string;
  } = $props();
</script>

<!-- Same look as a MultiSelect tag, so read-only and editable memberships match. -->
<span
  class="m-[2pt] inline-flex items-center rounded-[3pt] py-0 pr-[2pt] pl-[5pt] leading-normal whitespace-nowrap"
  style="background: var(--sms-selected-bg, light-dark(rgba(100, 120, 140, 0.15), rgba(120, 170, 255, 0.2)))"
>
  <span>{label}</span>
  {#if note}<span class="ml-1 text-muted">({note})</span>{/if}
</span>
