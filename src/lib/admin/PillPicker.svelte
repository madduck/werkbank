<script lang="ts">
  import Pill from '#lib/admin/Pill.svelte';

  export interface PickItem {
    key: string;
    label: string;
    /** Shown after the label, for example "from sign-in". */
    note?: string;
    /** Omit for a read-only pill. */
    onRemove?: () => void;
  }

  export interface PickOption {
    key: string;
    label: string;
  }

  let {
    label,
    placeholder,
    items,
    options,
    onAdd,
    disabled = false
  }: {
    /** Accessible name of the input and the list. */
    label: string;
    placeholder: string;
    items: PickItem[];
    /** Choices not yet picked. The list shows those that match the typed text. */
    options: PickOption[];
    onAdd: (key: string) => void;
    disabled?: boolean;
  } = $props();

  const listId = $props.id();
  let query = $state('');
  let open = $state(false);
  let active = $state(0);
  let input = $state<HTMLInputElement | null>(null);

  const matches = $derived(
    options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase()))
  );
  const showList = $derived(open && matches.length > 0);

  function pick(option: PickOption) {
    // Disabling the input would blur it and close the list, so the guard lives here.
    if (disabled) return;
    query = '';
    active = 0;
    onAdd(option.key);
    input?.focus();
  }

  function onkeydown(event: KeyboardEvent) {
    const n = matches.length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open = true;
      if (n) active = (active + (event.key === 'ArrowDown' ? 1 : n - 1)) % n;
    } else if (event.key === 'Enter' && showList) {
      event.preventDefault();
      pick(matches[active]);
    } else if (event.key === 'Escape') {
      open = false;
    }
  }

  /** Closes the list when focus leaves the widget, not when it moves inside it. */
  function onfocusout(event: FocusEvent) {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !(event.currentTarget as HTMLElement).contains(next)) open = false;
  }
</script>

<div class="relative" {onfocusout}>
  <!-- Clicking the empty part of the box focuses the input. Clicks on a pill's remove button are left alone. -->
  <div
    role="presentation"
    class="flex min-h-11 flex-wrap items-center gap-2 rounded-md border border-border bg-surface px-2 py-1 focus-within:ring-2 focus-within:ring-accent"
    onclick={(event) => {
      if (event.target === event.currentTarget) input?.focus();
    }}
  >
    {#each items as item (item.key)}
      <Pill label={item.label} note={item.note} {disabled} onRemove={item.onRemove} />
    {/each}
    {#if options.length}
      <input
        bind:this={input}
        bind:value={query}
        {placeholder}
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList ? `${listId}-${active}` : undefined}
        autocomplete="off"
        class="min-h-11 min-w-[8rem] flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted disabled:opacity-50"
        onfocus={() => (open = true)}
        oninput={() => {
          open = true;
          active = 0;
        }}
        {onkeydown}
      />
    {/if}
  </div>
  {#if showList}
    <ul
      id={listId}
      role="listbox"
      aria-label={label}
      class="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-md border border-border bg-surface py-1 shadow-lg"
    >
      {#each matches as option, i (option.key)}
        <li>
          <button
            type="button"
            id={`${listId}-${i}`}
            role="option"
            tabindex="-1"
            aria-selected={i === active}
            class={`block min-h-11 w-full px-3 py-2 text-left text-sm ${i === active ? 'bg-accent text-surface' : ''}`}
            onmousedown={(event) => event.preventDefault()}
            onclick={() => pick(option)}
          >
            {option.label}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>
