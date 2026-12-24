<script lang="ts">
  import { onMount } from "svelte";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { listDefinitions } from "#lib/api/endpoints";
  import type { DefinitionView } from "#lib/api/types";
  import { showToast } from "#lib/toast.svelte";

  let definitions = $state<DefinitionView[]>([]);

  onMount(async () => {
    try {
      definitions = (await listDefinitions()).items;
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      showToast(
        e instanceof ApiError ? e.message : "Could not load definitions.",
        "error",
      );
    }
  });
</script>

{#if definitions.length === 0}
  <p class="text-muted">No definitions are deployed yet.</p>
{:else}
  <ul class="space-y-2">
    {#each definitions as d (d.id)}
      <li
        class="flex items-center justify-between gap-3 border-b border-border py-2 text-sm"
      >
        <span>
          <span class="font-medium">{d.name}</span>
          <span class="text-muted"> · version {d.version}</span>
        </span>
        <a
          href={`/admin/definitions/${d.id}`}
          class="inline-flex min-h-11 items-center underline underline-offset-2"
        >
          Inspect or start
        </a>
      </li>
    {/each}
  </ul>
{/if}
