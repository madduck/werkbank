<script lang="ts">
  /** A submitted value. Only a link that the engine checked is clickable; it shows its whole address. */
  let { value, link }: { value: string; link: boolean } = $props();
</script>

{#if link}
  <a
    href={value}
    target="_blank"
    rel="noopener noreferrer"
    class="break-all underline underline-offset-2"
  >
    {value}
  </a>
{:else}{value}{/if}
