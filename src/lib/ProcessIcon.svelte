<script lang="ts">
  import { processIcon } from "./process-icon";

  let { name }: { name: string | null } = $props();
  const icon = $derived(processIcon(name));
</script>

<!-- Decorative: the process name next to it gives the meaning. -->
{#await icon then Icon}
  <Icon class="size-5 shrink-0" />
{/await}
