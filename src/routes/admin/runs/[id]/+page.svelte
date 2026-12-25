<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import {
    archiveRun,
    cancelRun,
    getRun,
    listRunTasks,
    submitTask,
  } from "#lib/api/endpoints";
  import { attemptFor, type Attempt } from "#lib/api/idempotency";
  import { appendPage, hasMore } from "#lib/api/paging";
  import ConfirmDialog, { type Pending } from "#lib/admin/ConfirmDialog.svelte";
  import { checkReason, runAction } from "#lib/admin/run-actions";
  import { formatDeadline } from "#lib/deadline";
  import { formatTime } from "#lib/time";
  import FormRenderer from "#lib/forms/FormRenderer.svelte";
  import {
    buildData,
    describeFieldError,
    initialValues,
    parseForm,
    type ParsedForm,
  } from "#lib/forms/schema";
  import { subscribe } from "#lib/live/socket";
  import { coalesce, shouldReadRun } from "#lib/live/updates";
  import type { RunTaskView, RunView } from "#lib/api/types";
  import { showToast } from "#lib/toast.svelte";

  let run = $state<RunView | null>(null);
  let tasks = $state<RunTaskView[]>([]);
  let tasksCursor = $state<string | null>(null);
  let moreBusy = $state(false);
  /** Bumped when the first page is replaced, so a Load more that was in flight is dropped. */
  let listVersion = 0;
  let failed = $state(false);

  /** The open proxy panel, if any. Only one task is recorded at a time. */
  let openTask = $state<RunTaskView | null>(null);
  let form = $state<ParsedForm | null>(null);
  let values = $state<Record<string, unknown>>({});
  let reason = $state("");
  let errors = $state<Record<string, string>>({});
  let busy = $state(false);
  let attempt: Attempt | null = null;
  let pending = $state<Pending | null>(null);
  let cancelAttempt: Attempt | null = null;
  let archiveAttempt: Attempt | null = null;

  async function load() {
    try {
      const id = page.params.id ?? "";
      const [r, t] = await Promise.all([getRun(id), listRunTasks(id)]);
      run = r;
      tasks = t.items;
      tasksCursor = t.next_cursor;
      listVersion += 1;
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      failed = true;
      showToast(
        e instanceof ApiError && e.status === 404
          ? "This run was not found, or you cannot see it."
          : "Could not load this run.",
        "error",
      );
    }
  }

  /** Reads the next page of open tasks and shows it below the rows already listed. */
  async function more() {
    const id = page.params.id ?? "";
    const version = listVersion;
    moreBusy = true;
    try {
      const next = await listRunTasks(id, tasksCursor);
      // A reload replaced the first page while this one loaded, so it no longer follows the list.
      if (version !== listVersion) return;
      tasks = appendPage(tasks, next);
      tasksCursor = next.next_cursor;
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      showToast("Could not load more tasks. Try again.", "error");
    } finally {
      moreBusy = false;
    }
  }

  function open(task: RunTaskView) {
    openTask = task;
    form = parseForm(task.form);
    values = initialValues(form);
    reason = "";
    errors = {};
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
      reason: reason.trim(),
    };
    attempt = attemptFor(attempt, JSON.stringify({ task: task.id, ...body }));
    busy = true;
    errors = {};
    try {
      await submitTask(task.id, body, attempt.key);
      attempt = null;
      openTask = null;
      showToast(`Recorded for ${task.actor.display_name}.`);
      await load();
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      if (e instanceof ApiError && e.fields) {
        errors = e.fields;
        showToast("Please fix the highlighted fields.", "error");
      } else if (e instanceof ApiError && e.status === 409) {
        showToast(
          "The run changed, or this record conflicts with an earlier one. It has been reloaded; check it and record again.",
          "error",
        );
        openTask = null;
        await load();
      } else if (e instanceof ApiError && e.status === 403) {
        showToast(
          "This step does not allow a proxy record, or you are not an administrator.",
          "error",
        );
      } else {
        showToast(
          e instanceof ApiError
            ? e.message
            : "Could not record the step. Try again.",
          "error",
        );
      }
    } finally {
      busy = false;
    }
  }

  /** Opens the confirmation for cancelling the run. The reason is required (ADR-0087). */
  function confirmCancel() {
    const current = run;
    if (!current) return;
    pending = {
      title: "Cancel this run?",
      message:
        "The run stops, and its waiting tasks close. Nobody can record a step in it after this. Cancelling cannot be undone.",
      confirmLabel: "Cancel run",
      reasonLabel: "Reason, kept in the run history",
      checkReason,
      run: (reason) => {
        const attempt = attemptFor(
          cancelAttempt,
          JSON.stringify({ run: current.id, reason }),
        );
        cancelAttempt = attempt;
        return command(
          () => cancelRun(current.id, { reason }, attempt.key),
          "Run cancelled.",
        );
      },
    };
  }

  /** Opens the confirmation for archiving a cancelled run. Its events are kept (ADR-0087). */
  function confirmArchive() {
    const current = run;
    if (!current) return;
    pending = {
      title: "Archive this run?",
      message:
        "The run leaves the default list. Its events are kept, and it shows under Archived on the runs page.",
      confirmLabel: "Archive run",
      run: () => {
        const attempt = attemptFor(archiveAttempt, current.id);
        archiveAttempt = attempt;
        return command(
          () => archiveRun(current.id, attempt.key),
          "Run archived.",
        );
      },
    };
  }

  /** Sends a cancel or archive command, then reads the run again. The outcome shows as a toast. */
  async function command(
    send: () => Promise<RunView>,
    done: string,
  ): Promise<boolean> {
    try {
      await send();
      showToast(done);
    } catch (e) {
      if (e instanceof AuthRequiredError) {
        redirectToLogin();
        return true;
      }
      showToast(failure(e), "error");
    }
    await load();
    return true;
  }

  function failure(e: unknown): string {
    if (!(e instanceof ApiError))
      return "Could not change this run. Try again.";
    if (e.status === 409) {
      if (e.problem === "run_not_running")
        return "This run is no longer running, so it cannot be cancelled. It has been reloaded.";
      if (e.problem === "run_not_cancelled")
        return "Only a cancelled run can be archived. This run is not cancelled. It has been reloaded.";
      if (e.problem === "run_already_archived")
        return "This run is already archived. It has been reloaded.";
      return "The run changed, or this request conflicts with an earlier one. It has been reloaded. Check it and try again.";
    }
    if (e.status === 403)
      return "Only administrators can cancel or archive a run.";
    if (e.status === 404) return "This run was not found.";
    if (e.status === 422)
      return "The engine rejected the reason. Check it and try again.";
    return e.message;
  }

  const reload = coalesce(load);

  onMount(() => {
    load();
    // Notices come only for runs you take part in (ADR-0072). For other runs this page does not
    // update until it is loaded again.
    return subscribe({
      onConnect: reload,
      onNotice: (notice) => {
        if (
          shouldReadRun(notice, {
            runId: page.params.id ?? "",
            headSeq: run?.head_seq ?? -1,
          })
        )
          reload();
      },
    });
  });
</script>

{#if !run}
  {#if !failed}<p class="text-muted">Loading…</p>{/if}
{:else}
  <h2 class="font-mono text-lg font-medium">Run {run.id.slice(0, 8)}</h2>
  <p class="mt-1 text-sm text-muted">
    {run.status} · revision {run.head_seq} · started {formatTime(
      run.started_at,
    ) ?? run.started_at}
  </p>

  {#if runAction(run.status) === "cancel"}
    <button
      type="button"
      onclick={confirmCancel}
      class="mt-4 min-h-11 rounded-md border border-border px-4 text-danger"
    >
      Cancel run
    </button>
  {:else if runAction(run.status) === "archive"}
    <button
      type="button"
      onclick={confirmArchive}
      class="mt-4 min-h-11 rounded-md border border-border px-4"
    >
      Archive run
    </button>
  {/if}

  <section class="mt-6" aria-labelledby="open-heading">
    <h3 id="open-heading" class="mb-2 font-medium">Open tasks</h3>
    {#if tasks.length === 0}
      <p class="text-muted">No open tasks.</p>
    {:else}
      <ul class="space-y-4">
        {#each tasks as t (t.id)}
          {let due = $derived(formatDeadline(t.deadline_at))}
          <li class="border-b border-border pb-4 text-sm">
            <div class="flex items-center justify-between gap-3">
              <span>
                <span class="font-medium">{t.step_name ?? t.step_id}</span>
                <span class="text-muted">
                  · {t.actor.display_name}{due ? ` · due ${due}` : ""}
                </span>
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
                  This records the step as done by you for {t.actor
                    .display_name}. {t.actor.display_name} does not sign in or receive
                  a token for it.
                </p>
                {#if form && !form.ok}
                  <p role="alert" class="text-danger">
                    {form.reason} Use the CLI for this step.
                  </p>
                {:else if form?.ok}
                  <FormRenderer
                    fields={form.fields}
                    bind:values
                    {errors}
                    disabled={busy}
                  />
                {/if}
                <div class="space-y-1">
                  <label for="proxy-reason" class="block font-medium">
                    Reason (required)
                  </label>
                  <input
                    id="proxy-reason"
                    bind:value={reason}
                    required
                    maxlength="1024"
                    disabled={busy}
                    aria-describedby={errors.reason
                      ? "proxy-reason-error"
                      : undefined}
                    class="w-full rounded-md border border-border bg-surface px-3 py-2 text-fg"
                  />
                  {#if errors.reason}
                    <p id="proxy-reason-error" role="alert" class="text-danger">
                      {describeFieldError(errors.reason)}
                    </p>
                  {/if}
                </div>
                <div class="flex gap-3">
                  <button
                    type="submit"
                    disabled={busy || !form?.ok || !reason.trim()}
                    class="min-h-11 rounded-md bg-accent px-4 font-medium text-surface disabled:opacity-50"
                  >
                    {busy ? "Recording…" : `Record for ${t.actor.display_name}`}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onclick={() => (openTask = null)}
                    class="min-h-11 rounded-md border border-border px-4"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            {/if}
          </li>
        {/each}
      </ul>
      {#if hasMore(tasksCursor)}
        <button
          type="button"
          onclick={more}
          disabled={moreBusy}
          class="mt-4 min-h-11 rounded-md border border-border px-4 disabled:opacity-50"
        >
          {moreBusy ? "Loading…" : "Load more"}
        </button>
      {/if}
    {/if}
  </section>
{/if}

<ConfirmDialog bind:pending />
