<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { ApiError, AuthRequiredError } from '#lib/api/client';
  import { redirectToLogin } from '#lib/api/auth';
  import { getRun, getTask, submitTask } from '#lib/api/endpoints';
  import { attemptFor, type Attempt } from '#lib/api/idempotency';
  import { formatDeadline } from '#lib/deadline';
  import FormRenderer from '#lib/forms/FormRenderer.svelte';
  import { buildData, parseForm, type ParsedForm } from '#lib/forms/schema';
  import type { RunView, TaskView } from '#lib/api/types';

  let task = $state<TaskView | null>(null);
  let run = $state<RunView | null>(null);
  let form = $state<ParsedForm | null>(null);
  let values = $state<Record<string, unknown>>({});
  let errors = $state<Record<string, string>>({});
  let notice = $state('');
  let loadError = $state('');
  let busy = $state(false);
  let attempt: Attempt | null = null;

  async function load() {
    try {
      const next = await getTask(page.params.id ?? '');
      task = next;
      form = parseForm(next.form);
      // Reload the run too, so a conflict shows where the run stands now.
      run = await getRun(next.run_id).catch(() => null);
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      loadError =
        e instanceof ApiError && e.status === 404
          ? 'This task was not found, or you cannot see it.'
          : 'Could not load this task.';
    }
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!task || !form?.ok) return;
    const body = { head_seq: task.head_seq, data: buildData(form.fields, values) };
    attempt = attemptFor(attempt, JSON.stringify(body));
    busy = true;
    errors = {};
    notice = '';
    try {
      await submitTask(task.id, body, attempt.key);
      attempt = null;
      await goto(`/?done=${encodeURIComponent(task.done_label ?? 'Submitted.')}`);
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      if (e instanceof ApiError && e.fields) {
        errors = e.fields;
        notice = 'Please fix the highlighted fields.';
      } else if (e instanceof ApiError && e.status === 409) {
        notice = 'The task changed, or this submission conflicts with an earlier one. It has been reloaded; check it and submit again.';
        await load();
      } else if (e instanceof ApiError && e.status === 403) {
        notice = 'You are not an actor on this task.';
      } else {
        notice = e instanceof ApiError ? e.message : 'Submission failed. Try again.';
      }
    } finally {
      busy = false;
    }
  }

  onMount(load);
</script>

{#if loadError}
  <p role="alert" class="text-danger">{loadError}</p>
{:else if !task}
  <p class="text-muted">Loading…</p>
{:else}
  {@const due = formatDeadline(task.deadline_at)}
  <h1 class="text-xl font-semibold">{task.step_name ?? 'Task'}</h1>
  {#if run}<p class="mt-1 text-sm text-muted">Run {run.id.slice(0, 8)} · {run.status}</p>{/if}
  {#if due}<p class="mt-1 text-sm text-muted">Due {due}</p>{/if}

  {#if task.status !== 'waiting'}
    <p class="mt-4 text-muted">This task is no longer waiting for you.</p>
  {:else if form && !form.ok}
    <p role="alert" class="mt-4 text-danger">{form.reason}</p>
  {:else}
    <form onsubmit={submit} class="mt-6 space-y-6">
      {#if form?.ok}
        <FormRenderer
          fields={form.fields}
          bind:values
          {errors}
          disabled={busy}
          candidates={task.candidates}
        />
      {/if}
      {#if notice}<p role="alert" class="text-sm text-danger">{notice}</p>{/if}
      <button
        type="submit"
        disabled={busy}
        class="rounded-md bg-accent px-4 py-2 font-medium text-surface disabled:opacity-50"
      >
        {busy ? 'Submitting…' : (task.action_label ?? 'Submit')}
      </button>
    </form>
  {/if}
{/if}
