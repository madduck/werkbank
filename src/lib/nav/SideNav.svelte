<script lang="ts">
  import { asset } from "$app/paths";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import type { CurrentUser } from "#lib/api/types";
  import type { MessageKey } from "#lib/i18n/en";
  import { listAllStartable } from "#lib/api/endpoints";
  import type { DefinitionView } from "#lib/api/types";
  import { t } from "#lib/i18n/i18n.svelte";
  import {
    connectionLabel,
    connectionTooltip,
    type ConnectionState,
  } from "#lib/live/connection";
  import NavIcon from "./NavIcon.svelte";
  import ProcessIcon from "#lib/ProcessIcon.svelte";
  import { startableNav } from "./startable-nav.svelte";
  import { isCurrent, navItems, type NavItem } from "./nav-items";
  import {
    SIDE_PANEL_MODES,
    sidePanel,
    type SidePanelMode,
  } from "./side-panel.svelte";

  let {
    user,
    connectionState,
    unreadTasks,
  }: {
    user: CurrentUser;
    connectionState: ConnectionState;
    unreadTasks: boolean;
  } = $props();
  /** Opened by the menu button on narrow screens, where hovering is not possible. */
  let open = $state(false);
  /** Set by clicking the collapsed icon: the pane expands as if hovered, until the mouse leaves it. */
  let pinned = $state(false);
  let aside: HTMLElement | undefined = $state();
  const items = $derived(navItems(user));
  /** The processes the user may start, when the user has chosen to see them. */
  let starts = $state<DefinitionView[]>([]);
  /** The start page open now, so the select shows its process. */
  const current = $derived(
    page.url.pathname.match(/^\/start\/([^/]+)/)?.[1] ?? "",
  );
  $effect(() => {
    if (!startableNav.show) {
      starts = [];
      return;
    }
    // The list is optional, so a failed read leaves it empty.
    listAllStartable()
      .then((all) => (starts = all))
      .catch(() => (starts = []));
  });

  function startChosen(e: Event) {
    const id = (e.currentTarget as HTMLSelectElement).value;
    if (id) void goto(`/start/${id}`);
  }

  // Touch and mouse both send pointerdown. A press outside the pane closes it on narrow screens.
  function closeOnOutsidePress(event: PointerEvent) {
    if (aside && !aside.contains(event.target as Node)) {
      open = false;
      pinned = false;
    }
  }

  // Tailwind only sees whole class names, so each mode lists its own.
  const RAIL: Record<SidePanelMode, string> = {
    collapsed: "",
    hover: "",
    expanded: "md:w-56",
  };
  const PANEL: Record<SidePanelMode, string> = {
    collapsed: "",
    hover: "md:group-hover:w-56 md:group-has-focus-visible:w-56",
    expanded: "md:w-full",
  };
  const LABEL: Record<SidePanelMode, MessageKey> = {
    collapsed: "nav.sidePanel.collapsed",
    hover: "nav.sidePanel.hover",
    expanded: "nav.sidePanel.expanded",
  };
  // Collapsed shows only the collapsed icon. Its hidden neighbours leave the row, so the icon stays
  // centred in the 3rem pane. Hover shows the hover icon, which is in the middle of the row, so it
  // is the one showing on a narrow pane. The others show once the pane is wide.
  function itemVisibility(
    item: SidePanelMode,
    mode: SidePanelMode,
    pinned: boolean,
  ): string {
    if (mode === "collapsed")
      return item === "collapsed" || pinned ? "" : "hidden!";
    if (item === "hover" || mode === "expanded") return "";
    return "invisible md:group-hover:visible md:group-has-focus-visible:visible";
  }
  // A highlight shows only while the pane is open: always in expanded mode, while the pointer or
  // focus is on the pane in hover mode, and after a click in collapsed mode.
  function selectedClass(
    item: SidePanelMode,
    mode: SidePanelMode,
    pinned: boolean,
  ): string {
    if (item !== mode) return "text-muted hover:text-fg";
    if (mode === "expanded" || (mode === "collapsed" && pinned))
      return "bg-accent/15 text-fg";
    if (mode === "collapsed") return "text-muted hover:text-fg";
    return "text-muted hover:text-fg md:group-hover:bg-accent/15 md:group-hover:text-fg md:group-has-focus-visible:bg-accent/15 md:group-has-focus-visible:text-fg";
  }
</script>

{#snippet entry(item: NavItem)}
  {#if item.href}
    <a
      href={item.href}
      title={t(item.labelKey)}
      onclick={() => (open = false)}
      aria-current={isCurrent(item.href, page.url.pathname)
        ? "page"
        : undefined}
      class="flex min-h-11 items-center gap-3 overflow-hidden rounded-md border-l-2 border-transparent pr-2 pl-2 whitespace-nowrap {isCurrent(
        item.href,
        page.url.pathname,
      )
        ? 'bg-accent/15 font-medium text-fg'
        : 'text-muted hover:text-fg'}"
    >
      <NavIcon name={item.icon} />
      <span>{t(item.labelKey)}</span>
    </a>
  {:else}
    <p
      class="mt-3 flex min-h-11 items-center gap-3 overflow-hidden border-l-2 border-transparent pr-2 pl-2 text-xs font-medium tracking-wide whitespace-nowrap text-muted uppercase"
    >
      <NavIcon name={item.icon} />
      <span>{t(item.labelKey)}</span>
    </p>
  {/if}
  {#each item.children ?? [] as child (child.labelKey)}
    {@render entry(child)}
  {/each}
{/snippet}

<svelte:window onpointerdown={closeOnOutsidePress} />

<!-- The pane is as tall as the window, and keeps its place while the page scrolls. Its width is 3rem, except in expanded mode on wide screens. -->
<aside
  bind:this={aside}
  class="group sticky top-0 z-40 h-dvh w-12 shrink-0 self-start {RAIL[
    sidePanel.mode
  ]}"
  onpointerleave={(event) => {
    if (event.pointerType === "mouse") pinned = false;
  }}
>
  <!-- Hover and focus widen the panel over the page. It is not in the flow, so the page does not move. -->
  <div
    id="side-panel"
    class="absolute inset-y-0 left-0 flex w-12 flex-col overflow-hidden border-r border-border bg-surface text-sm transition-[width] duration-200 ease-out {PANEL[
      sidePanel.mode
    ]} {open ? 'max-md:w-56' : ''} {pinned && sidePanel.mode === 'collapsed'
      ? 'md:w-56'
      : ''}"
  >
    <button
      type="button"
      aria-label={t("nav.menu")}
      aria-expanded={open}
      aria-controls="side-panel"
      onclick={() => (open = !open)}
      class="flex h-11 w-12 shrink-0 items-center justify-center md:hidden"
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
    <div class="flex h-12 shrink-0 items-center gap-2 px-2 font-semibold">
      <a
        href="/"
        title={connectionTooltip(connectionState)}
        class="flex min-w-0 flex-1 items-center gap-2 overflow-hidden whitespace-nowrap"
      >
        <span class="relative shrink-0">
          <img
            src={asset("logo.svg")}
            alt=""
            class="size-7 {connectionState === 'connected'
              ? 'logo-heartbeat'
              : connectionState === 'disconnected'
                ? 'logo-pulse'
                : ''}"
          />
          {#if unreadTasks}
            <span
              class="absolute bottom-0 right-0 size-2.5 rounded-full bg-accent ring-2 ring-surface"
              aria-hidden="true"
            ></span>
          {/if}
        </span>
        <span>Werkbank</span>
        {#if unreadTasks}
          <span class="sr-only">{t("nav.unreadTasks")}</span>
        {/if}
      </a>
      <span class="sr-only">
        {t("nav.liveUpdates", {
          state: connectionLabel(connectionState),
        })}
      </span>
    </div>
    <nav
      aria-label={t("nav.main")}
      class="flex min-h-0 flex-1 flex-col gap-1 overflow-x-hidden overflow-y-auto px-1 pb-4"
    >
      {#each items as item (item.labelKey)}
        {@render entry(item)}
      {/each}
      {#if starts.length > 0}
        <p
          class="mt-3 flex min-h-11 items-center gap-3 overflow-hidden border-l-2 border-transparent pr-2 pl-2 text-xs font-medium tracking-wide whitespace-nowrap text-muted uppercase"
        >
          <NavIcon name="play" />
          <span>{t("dashboard.start")}</span>
        </p>
        {#if starts.length > 3}
          <select
            aria-label={t("dashboard.start")}
            value={current}
            onchange={startChosen}
            class="mx-1 min-h-11 min-w-0 rounded-md border border-control bg-surface px-2 text-sm text-fg"
          >
            <option value="">{t("dashboard.start")}</option>
            {#each starts as d (d.id)}
              <option value={d.id}>{d.name}</option>
            {/each}
          </select>
        {:else}
          {#each starts as d (d.id)}
            <a
              href="/start/{d.id}"
              title={d.name}
              onclick={() => (open = false)}
              aria-current={isCurrent(`/start/${d.id}`, page.url.pathname)
                ? "page"
                : undefined}
              class="flex min-h-11 items-center gap-3 overflow-hidden rounded-md border-l-2 border-transparent pr-2 pl-2 whitespace-nowrap {isCurrent(
                `/start/${d.id}`,
                page.url.pathname,
              )
                ? 'bg-accent/15 font-medium text-fg'
                : 'text-muted hover:text-fg'}"
            >
              <ProcessIcon name={d.icon} />
              <span>{d.name}</span>
            </a>
          {/each}
        {/if}
      {/if}
    </nav>
    <!-- One row in every mode, so the controls keep their place. Narrow screens use the menu button only, so the mode choice is hidden there. -->
    <fieldset
      class="flex min-w-0 justify-center gap-6 px-1 pt-2 pb-2 max-md:hidden"
    >
      <legend class="sr-only">{t("nav.sidePanel.legend")}</legend>
      {#each SIDE_PANEL_MODES as mode (mode)}
        <label
          title={t(LABEL[mode])}
          class="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md transition-[opacity,visibility] duration-200 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent {itemVisibility(
            mode,
            sidePanel.mode,
            pinned,
          )} {selectedClass(mode, sidePanel.mode, pinned)}"
        >
          <input
            type="radio"
            name="side-panel-mode"
            value={mode}
            checked={sidePanel.mode === mode}
            onclick={() => {
              if (mode === "collapsed" && sidePanel.mode === "collapsed")
                pinned = !pinned;
            }}
            onchange={() => {
              pinned = false;
              sidePanel.set(mode);
            }}
            class="sr-only"
          />
          <NavIcon name={mode} />
          <span class="sr-only">{t(LABEL[mode])}</span>
        </label>
      {/each}
    </fieldset>
  </div>
</aside>
