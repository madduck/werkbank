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
  import { dueText, isOverdue } from "#lib/deadline";
  import { t } from "#lib/i18n/i18n.svelte";
  import { formatTime } from "#lib/time";
  import { focusAfterRefusal } from "#lib/forms/focus";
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
  import { runStateLabel } from "#lib/run-names";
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
  let formElement = $state<HTMLFormElement>();
  let heading = $state<HTMLElement>();
  let attempt: Attempt | null = null;
  let pending = $state<Pending | null>(null);
  let cancelAttempt: Attempt | null = null;
  let archiveAttempt: Attempt | null = null;

  async function load() {
    try {
      const id = page.params.id ?? "";
      const [r, list] = await Promise.all([getRun(id), listRunTasks(id)]);
      run = r;
      tasks = list.items;
      tasksCursor = list.next_cursor;
      listVersion += 1;
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      failed = true;
      showToast(
        e instanceof ApiError && e.status === 404
          ? t("run.notFound")
          : t("run.loadFailed"),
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
      showToast(t("adminRun.moreFailed"), "error");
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
      showToast(t("adminRun.recorded", { name: task.actor.display_name }));
      await load();
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      if (e instanceof ApiError && e.fields) {
        errors = e.fields;
        showToast(t("common.fixFields"), "error");
      } else if (e instanceof ApiError && e.status === 409) {
        showToast(t("adminRun.conflict"), "error");
        openTask = null;
        await load();
      } else if (e instanceof ApiError && e.status === 403) {
        showToast(t("adminRun.proxyForbidden"), "error");
      } else {
        showToast(
          e instanceof ApiError ? e.message : t("adminRun.recordFailed"),
          "error",
        );
      }
    } finally {
      busy = false;
    }
    await focusAfterRefusal(
      () => formElement,
      () => heading,
    );
  }

  /** Opens the confirmation for cancelling the run. The reason is required (ADR-0087). */
  function confirmCancel() {
    const current = run;
    if (!current) return;
    pending = {
      title: t("adminRun.cancelTitle"),
      message: t("adminRun.cancelMessage"),
      confirmLabel: t("adminRun.cancel"),
      reasonLabel: t("adminRun.cancelReason"),
      checkReason,
      run: (reason) => {
        const attempt = attemptFor(
          cancelAttempt,
          JSON.stringify({ run: current.id, reason }),
        );
        cancelAttempt = attempt;
        return command(
          () => cancelRun(current.id, { reason }, attempt.key),
          t("adminRun.cancelled"),
        );
      },
    };
  }

  /** Opens the confirmation for archiving a cancelled run. Its events are kept (ADR-0087). */
  function confirmArchive() {
    const current = run;
    if (!current) return;
    pending = {
      title: t("adminRun.archiveTitle"),
      message: t("adminRun.archiveMessage"),
      confirmLabel: t("adminRun.archive"),
      run: () => {
        const attempt = attemptFor(archiveAttempt, current.id);
        archiveAttempt = attempt;
        return command(
          () => archiveRun(current.id, attempt.key),
          t("adminRun.archived"),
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
    if (!(e instanceof ApiError)) return t("adminRun.failGeneric");
    if (e.status === 409) {
      if (e.problem === "run_not_running") return t("adminRun.failNotRunning");
      if (e.problem === "run_not_cancelled")
        return t("adminRun.failNotCancelled");
      if (e.problem === "run_already_archived")
        return t("adminRun.failAlreadyArchived");
      return t("adminRun.failConflict");
    }
    if (e.status === 403) return t("adminRun.failForbidden");
    if (e.status === 404) return t("run.notFound");
    if (e.status === 422) return t("adminRun.failRejected");
    return e.message;
  }

  const reload = coalesce(load);

  onMount(() => {
    load();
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
  {#if !failed}<p class="text-muted">{t("common.loading")}</p>{/if}
{:else}
  <h2 bind:this={heading} tabindex="-1" class="font-mono text-lg font-medium">
    {t("adminRun.title", { id: run.id.slice(0, 8) })}
  </h2>
  <p class="mt-1 text-sm text-muted">
    {t("adminRun.meta", {
      status: runStateLabel(run),
      revision: run.head_seq,
      time: formatTime(run.started_at) ?? run.started_at,
    })}
  </p>

  {#if runAction(run.status) === "cancel"}
    <button
      type="button"
      onclick={confirmCancel}
      class="mt-4 min-h-11 rounded-md border border-control px-4 text-danger"
    >
      {t("adminRun.cancel")}
    </button>
  {:else if runAction(run.status) === "archive"}
    <button
      type="button"
      onclick={confirmArchive}
      class="mt-4 min-h-11 rounded-md border border-control px-4"
    >
      {t("adminRun.archive")}
    </button>
  {/if}

  <section class="mt-6" aria-labelledby="open-heading">
    <h3 id="open-heading" class="mb-2 font-medium">
      {t("adminRun.openTasks")}
    </h3>
    {#if tasks.length === 0}
      <p class="text-muted">{t("adminRun.noOpenTasks")}</p>
    {:else}
      <ul class="space-y-4">
        {#each tasks as task (task.id)}
          {let due = $derived(dueText(task.deadline_at))}
          <li class="border-b border-border pb-4 text-sm">
            <div class="flex items-center justify-between gap-3">
              <span>
                <span class="font-medium">
                  {task.step_name ?? task.step_id}
                </span>
                <span class="text-muted">
                  · {task.actor.display_name}
                  {#if due}
                    · <span
                      class={{ "text-danger": isOverdue(task.deadline_at) }}
                    >
                      {due}
                    </span>
                  {/if}
                </span>
              </span>
              {#if openTask?.id !== task.id}
                <button
                  type="button"
                  onclick={() => open(task)}
                  class="min-h-11 rounded-md border border-control px-3 disabled:opacity-50"
                >
                  {t("adminRun.record", { name: task.actor.display_name })}
                </button>
              {/if}
            </div>

            {#if openTask?.id === task.id}
              <form
                bind:this={formElement}
                onsubmit={record}
                class="mt-3 space-y-4"
              >
                <p class="text-muted">
                  {t("adminRun.recordExplain", {
                    name: task.actor.display_name,
                  })}
                </p>
                {#if form && !form.ok}
                  <p role="alert" class="text-danger">
                    {t("adminRun.useCli", { reason: form.reason })}
                  </p>
                {:else if form?.ok}
                  <FormRenderer
                    fields={form.fields}
                    bind:values
                    {errors}
                    disabled={busy}
                    candidates={task.candidates}
                    zone={task.time_zone}
                  />
                {/if}
                <div class="space-y-1">
                  <label for="proxy-reason" class="block font-medium">
                    {t("adminRun.reasonLabel")}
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
                    aria-invalid={errors.reason ? true : undefined}
                    class="min-h-11 w-full rounded-md border border-control bg-surface px-3 py-2 text-fg"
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
                    {busy
                      ? t("adminRun.recording")
                      : t("adminRun.recordFor", {
                          name: task.actor.display_name,
                        })}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onclick={() => (openTask = null)}
                    class="min-h-11 rounded-md border border-control px-4"
                  >
                    {t("common.cancel")}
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
          class="mt-4 min-h-11 rounded-md border border-control px-4 disabled:opacity-50"
        >
          {moreBusy ? t("common.loading") : t("common.loadMore")}
        </button>
      {/if}
    {/if}
  </section>
{/if}

<ConfirmDialog bind:pending />
