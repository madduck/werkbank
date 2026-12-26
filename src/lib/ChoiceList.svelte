<script lang="ts">
  import { tick } from "svelte";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import X from "@lucide/svelte/icons/x";
  import { t } from "#lib/i18n/i18n.svelte";
  import { filterChoices, type Choice } from "./choice-list";
  import ProcessIcon from "./ProcessIcon.svelte";

  let {
    items,
    value,
    label,
    placeholder,
    clearLabel,
    onchange,
  }: {
    items: Choice[];
    value: string | null;
    /** The accessible name of the field. */
    label: string;
    /** Shown in the field when nothing is chosen. */
    placeholder: string;
    /** Given, the field has a button that clears the choice. */
    clearLabel?: string;
    onchange: (value: string | null) => void;
  } = $props();

  let open = $state(false);
  let query = $state("");
  let root = $state<HTMLElement>();
  let trigger = $state<HTMLButtonElement>();
  let panel = $state<HTMLElement>();
  let search = $state<HTMLInputElement>();
  const chosen = $derived(items.find((item) => item.value === value));
  const found = $derived(filterChoices(items, query, 200));

  async function show() {
    query = "";
    open = true;
    await tick();
    search?.focus();
  }

  function close(returnFocus: boolean) {
    open = false;
    if (returnFocus) trigger?.focus();
  }

  function pick(next: string | null) {
    close(true);
    onchange(next);
  }

  // The list opens in the page flow, so a scrolling pane cannot clip it.
  function keys(event: KeyboardEvent) {
    if (event.key === "Escape" && open) return close(true);
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const rows = [
      ...(panel?.querySelectorAll<HTMLButtonElement>("[role=option]") ?? []),
    ];
    if (rows.length === 0) return;
    event.preventDefault();
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === "ArrowDown"
        ? (at + 1) % rows.length
        : at <= 0
          ? rows.length - 1
          : at - 1;
    rows[next].focus();
  }

  // Focus that leaves the field closes the list. Pointer presses outside do too.
  function leave(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    if (next && !root?.contains(next)) open = false;
  }

  function pressOutside(event: PointerEvent) {
    if (open && !root?.contains(event.target as Node)) open = false;
  }
</script>

<svelte:window onpointerdown={pressOutside} />

<div bind:this={root} class="space-y-2">
  <div
    class="flex min-h-11 items-center gap-1 rounded-md border border-control bg-surface pr-1 text-fg"
  >
    <button
      bind:this={trigger}
      type="button"
      aria-label={label}
      aria-haspopup="listbox"
      aria-expanded={open}
      onclick={() => (open ? close(true) : show())}
      onfocusout={leave}
      onkeydown={(event) => {
        if (event.key === "ArrowDown" && !open) {
          event.preventDefault();
          void show();
        }
      }}
      class="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-2 text-left"
    >
      {#if chosen && chosen.icon !== undefined}
        <ProcessIcon name={chosen.icon} />
      {/if}
      <span class="truncate">{chosen ? chosen.label : placeholder}</span>
      <ChevronDown class="ml-auto size-4 shrink-0 text-muted" />
    </button>
    {#if clearLabel && value !== null}
      <button
        type="button"
        aria-label={clearLabel}
        onclick={() => pick(null)}
        class="flex min-h-11 min-w-11 items-center justify-center text-muted hover:text-fg"
      >
        <X class="size-4" />
      </button>
    {/if}
  </div>

  {#if open}
    <div
      bind:this={panel}
      class="space-y-2 rounded-md border border-border bg-surface p-2"
    >
      <label class="block">
        {t("choice.search")}
        <input
          bind:this={search}
          type="search"
          bind:value={query}
          onkeydown={keys}
          onfocusout={leave}
          class="mt-1 min-h-11 w-full rounded-md border border-control bg-surface px-2 text-fg"
        />
      </label>
      <div role="listbox" aria-label={label} class="max-h-80 overflow-y-auto">
        {#each found.shown as item (item.value)}
          <button
            type="button"
            role="option"
            aria-selected={item.value === value}
            onclick={() => pick(item.value)}
            onkeydown={keys}
            onfocusout={leave}
            class="flex min-h-11 w-full items-center gap-3 rounded-md px-2 text-left text-fg hover:bg-accent/10 focus:bg-accent/10 {item.value ===
            value
              ? 'bg-accent/15 font-medium'
              : ''}"
          >
            {#if item.icon !== undefined}
              <ProcessIcon name={item.icon} />
            {/if}
            <span class="truncate">{item.label}</span>
          </button>
        {:else}
          <p class="p-2 text-muted">{t("choice.none")}</p>
        {/each}
      </div>
      {#if found.total > found.shown.length}
        <p class="text-muted">
          {t("choice.more", { shown: found.shown.length, total: found.total })}
        </p>
      {/if}
    </div>
  {/if}
</div>
