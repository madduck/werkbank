<script lang="ts">
  import { page } from "$app/state";
  import type { CurrentUser } from "#lib/api/types";
  import { t } from "#lib/i18n/i18n.svelte";
  import { isCurrent, navItems, type NavItem } from "./nav-items";
  import { sidePanel } from "./side-panel.svelte";

  let { user }: { user: CurrentUser } = $props();
  /** Opened by the menu button, for touch screens. Hovering or focusing the panel also opens it. */
  let open = $state(false);
  const pinned = $derived(sidePanel.mode === "pinned");
  const items = $derived(navItems(user));
</script>

{#snippet entry(item: NavItem, nested: boolean)}
  {#if item.href}
    <a
      href={item.href}
      aria-current={isCurrent(item.href, page.url.pathname)
        ? "page"
        : undefined}
      class="flex min-h-11 items-center border-l-2 pr-2 {nested
        ? 'pl-6'
        : 'pl-3'} {isCurrent(item.href, page.url.pathname)
        ? 'border-accent font-medium'
        : 'border-transparent text-muted hover:text-fg'}"
    >
      {t(item.labelKey)}
    </a>
  {:else}
    <p class="mt-3 px-3 text-xs font-medium tracking-wide text-muted uppercase">
      {t(item.labelKey)}
    </p>
  {/if}
  {#each item.children ?? [] as child (child.labelKey)}
    {@render entry(child, true)}
  {/each}
{/snippet}

<!-- The rail is always 3rem wide. The panel is laid over the page unless it is pinned on wide screens. -->
<div class="group relative w-12 shrink-0 {pinned ? 'md:w-56' : ''}">
  <button
    type="button"
    aria-label={t("nav.menu")}
    aria-expanded={open}
    aria-controls="side-panel"
    onclick={() => (open = !open)}
    class="absolute top-0 left-0 z-50 flex h-11 w-12 items-center justify-center {pinned
      ? 'md:hidden'
      : ''}"
  >
    <svg
      viewBox="0 0 24 24"
      class="size-5"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      aria-hidden="true"
    >
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  </button>
  <nav
    id="side-panel"
    aria-label={t("nav.main")}
    class="absolute inset-y-0 left-0 z-40 w-56 flex-col gap-1 overflow-y-auto border-r border-border bg-surface px-2 pt-14 pb-4 text-sm {open
      ? 'flex'
      : 'hidden'} group-focus-within:flex group-hover:flex {pinned
      ? 'md:static md:flex md:pt-4'
      : ''}"
  >
    <button
      type="button"
      aria-pressed={pinned}
      onclick={() => sidePanel.set(pinned ? "hover" : "pinned")}
      class="mb-2 flex min-h-11 items-center border-l-2 pr-2 pl-3 {pinned
        ? 'border-accent font-medium'
        : 'border-transparent text-muted hover:text-fg'}"
    >
      {t("nav.pinSidePanel")}
    </button>
    {#each items as item (item.labelKey)}
      {@render entry(item, false)}
    {/each}
  </nav>
</div>
