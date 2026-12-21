<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { AuthRequiredError, ApiError } from '#lib/api/client';
  import { redirectToLogin } from '#lib/api/auth';
  import { listRuns, listTasks } from '#lib/api/endpoints';
  import type { RunView, TaskView } from '#lib/api/types';

  /** Polling is the baseline until the engine's update protocol is agreed (see AGENTS.md). */
  const POLL_MS = 60_000;
  let inFlight = false;

  let tasks = $state<TaskView[]>([]);
  let tasksCursor = $state<string | null>(null);
  let runs = $state<RunView[]>([]);
  let loading = $state(true);
  let error = $state('');
  const done = $derived(page.url.searchParams.get('done'));

  function fail(e: unknown) {
    if (e instanceof AuthRequiredError) return redirectToLogin();
    error = e instanceof ApiError ? e.message : 'Could not load your dashboard.';
  }

  async function load() {
    if (inFlight) return;
    inFlight = true;
    loading = true;
    error = '';
    try {
      const [t, r] = await Promise.all([listTasks(), listRuns()]);
      tasks = t.items;
      tasksCursor = t.next_cursor;
      runs = r.items;
    } catch (e) {
      fail(e);
    } finally {
      loading = false;
      inFlight = false;
    }
  }

  async function more() {
    if (!tasksCursor) return;
    try {
      const t = await listTasks(tasksCursor);
      tasks = [...tasks, ...t.items];
      tasksCursor = t.next_cursor;
    } catch (e) {
      fail(e);
    }
  }

  onMount(() => {
    load();
    // Poll only while the tab is visible, and refresh when it becomes visible again.
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  });
</script>

<h1 class="mb-6 text-xl font-semibold">Dashboard</h1>

{#if done}
  <p role="status" class="mb-6 rounded-md border border-border px-3 py-2">{done}</p>
{/if}

{#if error}
  <p role="alert" class="mb-6 text-danger">{error}</p>
{/if}

<section class="mb-8" aria-labelledby="waiting-heading">
  <div class="mb-2 flex items-baseline justify-between">
    <h2 id="waiting-heading" class="text-lg font-medium">Waiting on you</h2>
    <button type="button" onclick={load} class="text-sm underline underline-offset-2" disabled={loading}>Refresh</button>
  </div>

  {#if loading && tasks.length === 0}
    <p class="text-muted">Loading…</p>
  {:else if tasks.length === 0}
    <p class="text-muted">Nothing is waiting on you.</p>
  {:else}
    <ul>
      {#each tasks as t (t.id)}
        <li class="flex items-baseline justify-between gap-4 border-b border-border py-3">
          <a href="/tasks/{t.id}" class="font-medium underline underline-offset-2">{t.step_name ?? 'Task'}</a>
          <span class="text-sm text-muted">{t.action_label ?? ''}</span>
        </li>
      {/each}
    </ul>
    {#if tasksCursor}
      <button type="button" onclick={more} class="mt-4 text-sm underline underline-offset-2">Load more</button>
    {/if}
  {/if}
</section>

<section aria-labelledby="runs-heading">
  <h2 id="runs-heading" class="mb-2 text-lg font-medium">Runs you can see</h2>
  {#if runs.length === 0 && !loading}
    <p class="text-muted">No runs.</p>
  {:else}
    <ul>
      {#each runs as r (r.id)}
        <li class="flex items-baseline justify-between gap-4 border-b border-border py-3">
          <a href="/runs/{r.id}" class="font-mono text-sm underline underline-offset-2">{r.id.slice(0, 8)}</a>
          <span class="text-sm text-muted">{r.status}{r.active_steps.length ? ` · ${r.active_steps.map((s) => s.name ?? s.id).join(', ')}` : ''}</span>
        </li>
      {/each}
    </ul>
  {/if}
</section>
