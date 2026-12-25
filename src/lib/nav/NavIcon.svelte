<script module lang="ts">
  /** The icons of the side panel's items and its mode toggle. */
  export type IconName =
    | "home"
    | "play"
    | "list"
    | "layers"
    | "workflow"
    | "link"
    | "shield"
    | "collapsed"
    | "hover"
    | "expanded";
</script>

<script lang="ts">
  let { name }: { name: IconName } = $props();
</script>

<!-- Decorative: the label next to the icon gives the name. -->
<svg
  viewBox="0 0 24 24"
  class="size-5 shrink-0"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  {#if name === "home"}
    <path d="M3 11l9-8 9 8" />
    <path d="M5 10v10h14V10" />
  {:else if name === "play"}
    <circle cx="12" cy="12" r="9" />
    <path d="M10 8.5l5.5 3.5-5.5 3.5z" />
  {:else if name === "list"}
    <path d="M9 6h11M9 12h11M9 18h11" />
    <path d="M4 6h.01M4 12h.01M4 18h.01" />
  {:else if name === "layers"}
    <path d="M12 3l9 5-9 5-9-5z" />
    <path d="M3 13l9 5 9-5" />
  {:else if name === "workflow"}
    <rect x="3" y="3" width="6" height="6" rx="1" />
    <rect x="15" y="15" width="6" height="6" rx="1" />
    <path d="M9 6h3a3 3 0 0 1 3 3v6" />
  {:else if name === "link"}
    <path d="M10 13a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.2 1.2" />
    <path d="M14 11a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.2-1.2" />
  {:else if name === "shield"}
    <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
  {:else if name === "collapsed"}
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M8 4v16" />
  {:else if name === "hover"}
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M8 4v16" />
    <path d="M12 12h5M15 10l2 2-2 2" />
  {:else}
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M12 4v16" />
    <path d="M15 9h3M15 12h3M15 15h3" />
  {/if}
</svg>
