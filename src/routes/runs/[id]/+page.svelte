<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { ApiError, AuthRequiredError } from '#lib/api/client';
  import { redirectToLogin } from '#lib/api/auth';
  import { getDeliverables, getMe, getRun } from '#lib/api/endpoints';
  import { toRows, type DeliverableRow } from '#lib/deliverables';
  import { formatTime } from '#lib/time';
  import { mustClear } from '#lib/session-scope';
  import { subscribe } from '#lib/live/socket';
  import { coalesce, shouldReadRun } from '#lib/live/updates';
  import type { RunView } from '#lib/api/types';

  let run = $state<RunView | null>(null);
  let rows = $state<DeliverableRow[]>([]);
  /** The user whose reference data is on screen. Changing user clears it. */
  let loadedFor = $state<string | null>(null);
  let runError = $state('');
  let deliverableNotice = $state('');
  let loading = $state(true);

  function fail(e: unknown): void {
    if (e instanceof AuthRequiredError) return redirectToLogin();
    runError = e instanceof ApiError && e.status === 404 ? 'This run was not found, or you cannot see it.' : 'Could not load this run.';
  }

  async function load() {
    loading = true;
    runError = '';
    try {
      const me = await getMe();
      if (mustClear(loadedFor, me.id)) {
        rows = [];
        deliverableNotice = '';
      }
      loadedFor = me.id;
      run = await getRun(page.params.id ?? '');
      await loadDeliverables();
    } catch (e) {
      fail(e);
    } finally {
      loading = false;
    }
  }

  async function loadDeliverables() {
    deliverableNotice = '';
    try {
      rows = toRows(await getDeliverables(page.params.id ?? ''));
    } catch (e) {
      rows = [];
      if (e instanceof AuthRequiredError) return redirectToLogin();
      if (e instanceof ApiError && e.status === 403) {
        deliverableNotice = 'You cannot see the reference data for this run.';
      } else if (e instanceof ApiError && e.status === 503) {
        deliverableNotice = 'Reference data is temporarily unavailable. Try again shortly.';
      } else {
        deliverableNotice = 'Could not load reference data.';
      }
    }
  }

  const reload = coalesce(load);

  onMount(() => {
    reload();
    return subscribe({
      onConnect: reload,
      onNotice: (notice) => {
        if (shouldReadRun(notice, { runId: page.params.id ?? '', headSeq: run?.head_seq ?? -1 })) reload();
      }
    });
  });
</script>

<h1 class="mb-4 text-xl font-semibold">Run</h1>

{#if loading && !run}
  <p class="text-muted">Loading…</p>
{:else if runError}
  <p role="alert" class="text-danger">{runError}</p>
{:else if run}
  <dl class="mb-8 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
    <dt class="text-muted">Status</dt><dd>{run.status}</dd>
    <dt class="text-muted">Started</dt><dd><time datetime={run.started_at} title={run.started_at}>{formatTime(run.started_at) ?? run.started_at}</time></dd>
    {#if run.completed_at}<dt class="text-muted">Completed</dt><dd><time datetime={run.completed_at} title={run.completed_at}>{formatTime(run.completed_at) ?? run.completed_at}</time></dd>{/if}
    <dt class="text-muted">Active steps</dt>
    <dd>{run.active_steps.length ? run.active_steps.map((s) => s.name ?? s.id).join(', ') : 'None'}</dd>
  </dl>

  <section aria-labelledby="ref-heading">
    <h2 id="ref-heading" class="mb-1 text-lg font-medium">Reference data</h2>
    <p class="mb-4 text-sm text-muted">For reading only. Values are not filled into any form.</p>

    {#if deliverableNotice}
      <p role="status" class="text-muted">{deliverableNotice}</p>
    {:else if rows.length === 0}
      <p class="text-muted">Nothing to show.</p>
    {:else}
      {#each rows as row (row.step)}
        <div class="mb-4 border-b border-border pb-3">
          <h3 class="text-sm font-medium">{row.name}</h3>
          {#if !row.present}
            <p class="text-sm text-muted">No record for this step.</p>
          {:else}
            <dl class="mt-1 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
              {#each row.fields as [key, value] (key)}
                <dt class="text-muted">{key}</dt>
                <dd class="whitespace-pre-wrap break-words">{value}</dd>
              {/each}
            </dl>
          {/if}
        </div>
      {/each}
    {/if}
  </section>
{/if}
