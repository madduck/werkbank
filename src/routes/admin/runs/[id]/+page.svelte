<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { ApiError, AuthRequiredError } from '#lib/api/client';
  import { redirectToLogin } from '#lib/api/auth';
  import { getRun, listRunTasks, submitTask } from '#lib/api/endpoints';
  import { attemptFor, type Attempt } from '#lib/api/idempotency';
  import FormRenderer from '#lib/forms/FormRenderer.svelte';
  import { buildData, describeFieldError, parseForm, type ParsedForm } from '#lib/forms/schema';
  import { subscribe } from '#lib/live/socket';
  import { coalesce, shouldReadRun } from '#lib/live/updates';
  import type { RunTaskView, RunView } from '#lib/api/types';

  let run = $state<RunView | null>(null);
  let tasks = $state<RunTaskView[]>([]);
  let loadError = $state('');
  let notice = $state('');

  /** The open proxy panel, if any. Only one task is recorded at a time. */
  let openTask = $state<RunTaskView | null>(null);
  let form = $state<ParsedForm | null>(null);
  let values = $state<Record<string, unknown>>({});
  let reason = $state('');
  let errors = $state<Record<string, string>>({});
  let busy = $state(false);
  let attempt: Attempt | null = null;

  async function load() {
    try {
      const id = page.params.id ?? '';
      [run, tasks] = await Promise.all([getRun(id), listRunTasks(id).then((r) => r.items)]);
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      loadError =
        e instanceof ApiError && e.status === 404 ? 'This run was not found, or you cannot see it.' : 'Could not load this run.';
    }
  }

  function open(task: RunTaskView) {
    openTask = task;
    form = parseForm(task.form);
    values = {};
    reason = '';
    errors = {};
    notice = '';
  }

  /**
   * Records the step as completed for the assignee. The engine names this administrator and the
   * assignee in the history. No token or credential of the assignee is used (ADR-0083).
   */
  async function record(event: SubmitEvent) {
    event.preventDefault();
    if (!openTask || !form?.ok) return;
    const task = openTask;
    const body = {
      head_seq: task.head_seq,
      data: buildData(form.fields, values),
      reason: reason.trim()
    };
    attempt = attemptFor(attempt, JSON.stringify({ task: task.id, ...body }));
    busy = true;
    errors = {};
    notice = '';
    try {
      await submitTask(task.id, body, attempt.key);
      attempt = null;
      openTask = null;
      notice = `Recorded for ${task.actor.display_name}.`;
      await load();
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      if (e instanceof ApiError && e.fields) {
        errors = e.fields;
        notice = 'Please fix the highlighted fields.';
      } else if (e instanceof ApiError && e.status === 409) {
        notice = 'The run changed, or this record conflicts with an earlier one. It has been reloaded; check it and record again.';
        openTask = null;
        await load();
      } else if (e instanceof ApiError && e.status === 403) {
        notice = 'This step does not allow a proxy record, or you are not an administrator.';
      } else {
        notice = e instanceof ApiError ? e.message : 'Could not record the step. Try again.';
      }
    } finally {
      busy = false;
    }
  }

  const reload = coalesce(load);

  onMount(() => {
    load();
    // Notices come only for runs you take part in (ADR-0072). For other runs this page does not
    // update until it is loaded again.
    return subscribe({
      onConnect: reload,
      onNotice: (notice) => {
        if (shouldReadRun(notice, { runId: page.params.id ?? '', headSeq: run?.head_seq ?? -1 })) reload();
      }
    });
  });
</script>

{#if loadError}
  <p role="alert" class="text-danger">{loadError}</p>
{:else if !run}
  <p class="text-muted">Loading…</p>
{:else}
  <h2 class="font-mono text-lg font-medium">Run {run.id.slice(0, 8)}</h2>
  <p class="mt-1 text-sm text-muted">{run.status} · revision {run.head_seq} · started {new Date(run.started_at).toLocaleString()}</p>

  {#if notice}<p role="status" class="mt-4 text-sm">{notice}</p>{/if}

  <section class="mt-6" aria-labelledby="open-heading">
    <h3 id="open-heading" class="mb-2 font-medium">Open tasks</h3>
    {#if tasks.length === 0}
      <p class="text-muted">No open tasks.</p>
    {:else}
      <ul class="space-y-4">
        {#each tasks as t (t.id)}
          <li class="border-b border-border pb-4 text-sm">
            <div class="flex items-center justify-between gap-3">
              <span>
                <span class="font-medium">{t.step_name ?? t.step_id}</span>
                <span class="text-muted"> · {t.actor.display_name}</span>
              </span>
              {#if openTask?.id !== t.id}
                <button
                  type="button"
                  onclick={() => open(t)}
                  class="min-h-11 rounded-md border border-border px-3 disabled:opacity-50"
                >
                  Record as {t.actor.display_name}
                </button>
              {/if}
            </div>

            {#if openTask?.id === t.id}
              <form onsubmit={record} class="mt-3 space-y-4">
                <p class="text-muted">
                  This records the step as done by you for {t.actor.display_name}. {t.actor.display_name} does not sign in
                  or receive a token for it.
                </p>
                {#if form && !form.ok}
                  <p role="alert" class="text-danger">{form.reason} Use the CLI for this step.</p>
                {:else if form?.ok}
                  <FormRenderer fields={form.fields} bind:values {errors} disabled={busy} />
                {/if}
                <div class="space-y-1">
                  <label for="proxy-reason" class="block font-medium">Reason (required)</label>
                  <input
                    id="proxy-reason"
                    bind:value={reason}
                    required
                    maxlength="1024"
                    disabled={busy}
                    aria-describedby={errors.reason ? 'proxy-reason-error' : undefined}
                    class="w-full rounded-md border border-border bg-surface px-3 py-2 text-fg"
                  />
                  {#if errors.reason}
                    <p id="proxy-reason-error" role="alert" class="text-danger">{describeFieldError(errors.reason)}</p>
                  {/if}
                </div>
                <div class="flex gap-3">
                  <button
                    type="submit"
                    disabled={busy || !form?.ok || !reason.trim()}
                    class="min-h-11 rounded-md bg-accent px-4 font-medium text-surface disabled:opacity-50"
                  >
                    {busy ? 'Recording…' : `Record for ${t.actor.display_name}`}
                  </button>
                  <button type="button" disabled={busy} onclick={() => (openTask = null)} class="min-h-11 rounded-md border border-border px-4">
                    Cancel
                  </button>
                </div>
              </form>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}
