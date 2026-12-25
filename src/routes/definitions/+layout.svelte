<script lang="ts">
  import type { Snippet } from "svelte";
  import DesignersOnly from "#lib/DesignersOnly.svelte";

  let { children }: { children: Snippet } = $props();
</script>

<DesignersOnly>{@render children()}</DesignersOnly>
