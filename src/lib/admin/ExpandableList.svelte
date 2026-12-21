<script lang="ts">
  import { abbreviate } from './abbreviate';

  export interface Entry {
    /** Unique within the list. A person can hold a local and a provider row for one group. */
    key: string;
    /** Passed to `onRemove`: the group name or the user id. */
    target: string;
    name: string;
    /** Only local memberships can be removed here. */
    removable: boolean;
    note?: string;
  }

  let {
    entries,
    label,
    emptyText,
    busy = false,
    onRemove
  }: {
    entries: Entry[];
    /** Names the list for screen readers, e.g. "Groups of Jane". */
    label: string;
    emptyText: string;
    busy?: boolean;
    onRemove: (target: string) => void;
  } = $props();

  let open = $state(false);
</script>

{#if entries.length === 0}
  <span class="text-muted">{emptyText}</span>
{:else}
  <button
    type="button"
    class="inline-flex min-h-11 items-center text-left underline underline-offset-2"
    aria-expanded={open}
    onclick={() => (open = !open)}
  >
    {open ? 'Show less' : abbreviate(entries.map((e) => e.name))}
  </button>
  {#if open}
    <ul class="mt-2 space-y-1" aria-label={label}>
      {#each entries as entry (entry.key)}
        <li class="flex items-center justify-between gap-3">
          <span>
            {entry.name}
            {#if entry.note}<span class="text-muted">({entry.note})</span>{/if}
          </span>
          {#if entry.removable}
            <button
              type="button"
              disabled={busy}
              onclick={() => onRemove(entry.target)}
              class="min-h-11 rounded-md border border-border px-3 text-sm disabled:opacity-50"
            >
              Remove {entry.name}
            </button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
{/if}
