<script lang="ts">
  import { onMount } from 'svelte';
  import { ApiError, AuthRequiredError } from '#lib/api/client';
  import { redirectToLogin } from '#lib/api/auth';
  import { listRuns } from '#lib/api/endpoints';
  import type { RunView } from '#lib/api/types';
  import { subscribe } from '#lib/live/socket';
  import { coalesce, FALLBACK_POLL_MS } from '#lib/live/updates';

  let runs = $state<RunView[]>([]);
  let error = $state('');

  async function load() {
    try {
      // The first page of runs you can see, newest activity first. Open runs are those still running.
      runs = (await listRuns()).items.filter((r) => r.status === 'running');
      error = '';
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      error = e instanceof ApiError ? e.message : 'Could not load runs.';
    }
  }

  const reload = coalesce(load);

  onMount(() => {
    reload();
    // Notices cover only runs you take part in, and this page lists every open run. Poll slowly for the rest.
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') reload();
    }, FALLBACK_POLL_MS);
    const stop = subscribe({ onConnect: reload, onNotice: reload });
    return () => {
      clearInterval(timer);
      stop();
    };
  });
</script>

{#if error}<p role="alert" class="text-danger">{error}</p>{/if}

{#if runs.length === 0 && !error}
  <p class="text-muted">No open runs.</p>
{:else}
  <ul class="space-y-3">
    {#each runs as r (r.id)}
      <li class="border-b border-border pb-3 text-sm">
        <div class="flex justify-between gap-3">
          <a href={`/admin/runs/${r.id}`} class="font-mono underline underline-offset-2">{r.id.slice(0, 8)}</a>
          <span class="text-muted">started {new Date(r.started_at).toLocaleString()}</span>
        </div>
        <ul class="mt-1 space-y-0.5">
          {#each r.active_steps as s (s.id)}
            <li>
              {s.name ?? s.id}
              <span class="text-muted">· waiting on {s.waiting_on.map((p) => p.display_name).join(', ') || 'nobody'}</span>
            </li>
          {:else}
            <li class="text-muted">No open steps</li>
          {/each}
        </ul>
      </li>
    {/each}
  </ul>
{/if}
