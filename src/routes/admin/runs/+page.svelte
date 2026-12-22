<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { ApiError, AuthRequiredError } from '#lib/api/client';
  import { redirectToLogin } from '#lib/api/auth';
  import { listRuns } from '#lib/api/endpoints';
  import type { RunView } from '#lib/api/types';
  import { subscribe } from '#lib/live/socket';
  import { coalesce, FALLBACK_POLL_MS } from '#lib/live/updates';

  let runs = $state<RunView[]>([]);
  let error = $state('');
  /** `?archived=true` lists archived runs only. The default list leaves them out (ADR-0087). */
  const archived = $derived(page.url.searchParams.get('archived') === 'true');

  async function load() {
    try {
      // The first page of runs you can see, newest activity first. The current list keeps running
      // and cancelled runs, and hides completed ones as this page always has.
      const items = (await listRuns(archived)).items;
      runs = archived ? items : items.filter((r) => r.status !== 'completed');
      error = '';
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      error = e instanceof ApiError ? e.message : 'Could not load runs.';
    }
  }

  const reload = coalesce(load);

  // Changing list starts empty, so rows from the other list do not show under this tab.
  $effect(() => {
    void archived;
    runs = [];
    reload();
  });

  onMount(() => {
    // Notices cover only runs you take part in, and this page lists every run. Poll slowly for the rest.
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

<nav aria-label="Run lists" class="mb-4 flex gap-x-6 border-b border-border text-sm">
  <a
    href="/admin/runs"
    aria-current={archived ? undefined : 'page'}
    class="-mb-px inline-flex min-h-11 items-center border-b-2 px-1 {archived ? 'border-transparent text-muted' : 'border-accent font-medium'}"
  >
    Current
  </a>
  <a
    href="/admin/runs?archived=true"
    aria-current={archived ? 'page' : undefined}
    class="-mb-px inline-flex min-h-11 items-center border-b-2 px-1 {archived ? 'border-accent font-medium' : 'border-transparent text-muted'}"
  >
    Archived
  </a>
</nav>

{#if runs.length === 0 && !error}
  <p class="text-muted">{archived ? 'No archived runs.' : 'No current runs.'}</p>
{:else}
  <ul class="space-y-3">
    {#each runs as r (r.id)}
      <li class="border-b border-border pb-3 text-sm">
        <div class="flex justify-between gap-3">
          <a href={`/admin/runs/${r.id}`} class="font-mono underline underline-offset-2">{r.id.slice(0, 8)}</a>
          <span class="text-muted">{r.status} · started {new Date(r.started_at).toLocaleString()}</span>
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
