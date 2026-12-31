<script lang="ts">
  import { onMount, tick } from "svelte";
  import { page } from "$app/state";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import {
    closeVote,
    getDeliverables,
    getMe,
    getProgress,
    getRun,
    getTask,
    listAllRunTasks,
    listWaitingInRun,
    renameRun,
    revertRun,
    undoRevert,
  } from "#lib/api/endpoints";
  import { attemptFor, type Attempt } from "#lib/api/idempotency";
  import { toRows, type DeliverableRow } from "#lib/deliverables";
  import { formatTime } from "#lib/time";
  import { t } from "#lib/i18n/i18n.svelte";
  import { runStateLabel } from "#lib/run-names";
  import { mustClear } from "#lib/session-scope";
  import { subscribe } from "#lib/live/socket";
  import { showToast } from "#lib/toast.svelte";
  import { coalesce, shouldReadRun } from "#lib/live/updates";
  import ConfirmDialog, { type Pending } from "#lib/admin/ConfirmDialog.svelte";
  import type { MessageKey } from "#lib/i18n/en";
  import { closingText } from "#lib/tally";
  import RunCommands from "#lib/admin/RunCommands.svelte";
  import RunSteps from "#lib/RunSteps.svelte";
  import ProcessOverview from "#lib/ProcessOverview.svelte";
  import type {
    ActivationView,
    CurrentUser,
    RevertView,
    RunProgress,
    RunTaskView,
    RunView,
    TaskView,
  } from "#lib/api/types";

  let run = $state<RunView | null>(null);
  let progress = $state<RunProgress | null>(null);
  /** The caller's waiting tasks in this run, soonest deadline first. Each is a form in its step. */
  let myTasks = $state<TaskView[]>([]);
  /** Open tasks of other people, which an administrator can record for them. */
  let proxies = $state<RunTaskView[]>([]);
  let me = $state<CurrentUser | null>(null);
  let newName = $state("");
  let renameError = $state("");
  let renaming = $state(false);
  let attempt: Attempt | null = null;
  let rows = $state<DeliverableRow[]>([]);
  /** The user whose reference data is on screen. Changing user clears it. */
  let loadedFor = $state<string | null>(null);
  let loading = $state(true);
  let room = $state(0);
  /** Whether there is room for the process beside the steps. */
  const beside = $derived(room >= 800);
  /** Counts the reads, so that a slow one does not replace what a later one brought. */
  let reads = 0;
  let latest: Promise<void> = Promise.resolve();

  function fail(e: unknown): void {
    if (e instanceof AuthRequiredError) return redirectToLogin();
    showToast(
      e instanceof ApiError && e.status === 404
        ? t("run.notFound")
        : t("run.loadFailed"),
      "error",
    );
  }

  /** Reads the run. If another read starts meanwhile, this also waits for that one. */
  function load(): Promise<void> {
    return (latest = readAll(++reads));
  }

  async function readAll(read: number): Promise<void> {
    loading = true;
    try {
      const who = await getMe();
      me = who;
      if (mustClear(loadedFor, who.id)) {
        rows = [];
        myTasks = [];
        proxies = [];
      }
      loadedFor = who.id;
      const id = page.params.id ?? "";
      // Everything at once, so that data that come later do not push a form down.
      const next = await Promise.all([
        getRun(id),
        getProgress(id),
        loadTasks(id),
        loadDeliverables(id),
        who.is_admin ? listAllRunTasks(id) : [],
      ]);
      if (read !== reads) return latest;
      [run, progress, myTasks, rows] = next;
      proxies = next[4].filter((task) => task.actor.id !== who.id);
    } catch (e) {
      fail(e);
    } finally {
      loading = false;
    }
  }

  /** Only reading one task brings the earlier answers for its form (ADR-0124). */
  async function loadTasks(id: string): Promise<TaskView[]> {
    const tasks = await Promise.all(
      (await listWaitingInRun(id)).map((task) =>
        getTask(task.id).catch((e) => {
          if (e instanceof ApiError && e.status === 404) return null;
          throw e;
        }),
      ),
    );
    return tasks.filter((task) => task?.status === "waiting") as TaskView[];
  }

  async function loadDeliverables(id: string): Promise<DeliverableRow[]> {
    try {
      return toRows(await getDeliverables(id));
    } catch (e) {
      if (e instanceof AuthRequiredError) throw e;
      // The engine answers 404 for a run the caller cannot see (ADR-0074). Show no reference data.
      if (e instanceof ApiError && e.status === 404) return [];
      if (e instanceof ApiError && e.status === 403) {
        showToast(t("run.refForbidden"), "error");
      } else if (e instanceof ApiError && e.status === 503) {
        showToast(t("run.refUnavailable"), "error");
      } else {
        showToast(t("run.refFailed"), "error");
      }
      return [];
    }
  }

  /** Only the starter may rename the run. The engine checks again, so this only hides the form. */
  async function rename(event: SubmitEvent) {
    event.preventDefault();
    if (!run) return;
    const body = { name: newName.trim() };
    attempt = attemptFor(attempt, JSON.stringify(body));
    renaming = true;
    renameError = "";
    try {
      run = await renameRun(run.id, body, attempt.key);
      attempt = null;
      newName = "";
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      if (e instanceof ApiError && e.status === 422)
        renameError = t("run.nameRule");
      else if (e instanceof ApiError && e.status === 403)
        renameError = t("run.onlyStarter");
      else renameError = t("run.renameFailed");
    } finally {
      renaming = false;
    }
  }

  let pending = $state<Pending | null>(null);
  let revertAttempt: Attempt | null = null;

  /** Why the engine refused to send the run back, or to undo that (ADR-0124). */
  const refusals: Record<string, MessageKey> = {
    stale_revision: "run.back.stale",
    activation_closed: "run.back.stale",
    deadline_passed: "run.close.late",
    step_not_done: "run.back.stale",
    no_revert: "run.back.stale",
    step_has_no_actor: "run.back.nobody",
    too_few_actors: "run.back.tooFew",
    actor_inactive: "run.back.inactive",
    work_since_revert: "run.back.tooLate",
    run_not_running: "run.back.ended",
  };

  /** The names of steps by ID, in the order of the run. */
  function stepNames(ids: string[]): string {
    const names = new Map(
      progress?.items.map((step) => [
        step.step_id,
        step.step_name ?? step.step_id,
      ]),
    );
    return ids.map((id) => names.get(id) ?? id).join(", ");
  }

  /** Sends a command, says how it went and reads the run again. */
  async function change(
    fingerprint: string,
    send: (key: string) => Promise<RunView>,
    done: MessageKey,
  ): Promise<boolean> {
    revertAttempt = attemptFor(revertAttempt, fingerprint);
    try {
      await send(revertAttempt.key);
      showToast(t(done));
    } catch (e) {
      if (e instanceof AuthRequiredError) {
        redirectToLogin();
        return true;
      }
      const known =
        e instanceof ApiError ? refusals[e.problem ?? ""] : undefined;
      showToast(t(known ?? "run.back.failed"), "error");
    }
    revertAttempt = null;
    await load();
    return true;
  }

  function confirmSendBack(step: ActivationView) {
    if (!run || !progress) return;
    const { id } = run;
    const { head_seq } = progress;
    const undoes = step.undoes ?? [];
    pending = {
      title: t("run.back.title", { step: step.step_name ?? step.step_id }),
      message: undoes.length
        ? t("run.back.undoes", { steps: stepNames(undoes) })
        : t("run.back.undoesNothing"),
      confirmLabel: t("run.back.confirm"),
      reasonLabel: t("run.back.reasonLabel"),
      run: (reason) =>
        change(
          JSON.stringify([id, step.step_id, reason, head_seq]),
          (key) => revertRun(id, step.step_id, reason, head_seq, key),
          "run.back.done",
        ),
    };
  }

  function confirmUndo(revert: RevertView) {
    if (!run || !progress) return;
    const { id } = run;
    const { head_seq } = progress;
    const discards = revert.discards.length > 0;
    pending = {
      title: t("run.back.undoTitle"),
      message: discards
        ? t("run.back.undoDiscards", { steps: stepNames(revert.discards) })
        : t("run.back.undoPlain"),
      confirmLabel: t("run.back.undo"),
      reasonLabel: discards ? t("run.back.reasonLabel") : undefined,
      run: (reason) =>
        change(
          JSON.stringify([id, "undo", reason, head_seq]),
          (key) => undoRevert(id, reason || null, head_seq, key),
          "run.back.undone",
        ),
    };
  }

  function confirmClose(vote: ActivationView) {
    if (!progress || !vote.tally) return;
    const { head_seq } = progress;
    pending = {
      title: t("run.close.title", { step: vote.step_name ?? vote.step_id }),
      message: closingText(vote.tally),
      confirmLabel: t("run.close.confirm"),
      run: () =>
        change(
          JSON.stringify([vote.id, "close", head_seq]),
          (key) => closeVote(vote.id, head_seq, key),
          "run.close.done",
        ),
    };
  }

  /** Goes to a step, for the eyes and for the keyboard. */
  async function show(activationId: string) {
    await tick();
    const step = document.getElementById(activationId);
    step?.focus({ preventScroll: true });
    step?.scrollIntoView();
  }

  /** After a step is done, the reader goes on with their next one here, or sees this one finished. */
  async function submitted(done: TaskView) {
    const mine = myTasks.some((task) => task.id === done.id);
    await load();
    const next = mine && myTasks.find((task) => task.id !== done.id);
    await show((next || done).activation_id);
  }

  const reload = coalesce(load);

  onMount(() => {
    // The steps come after the page, so the browser cannot find the one in the address by itself.
    load().then(() => show(page.url.hash.slice(1)));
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

<svelte:head>
  <title>{run?.name ?? t("run.title")} · Werkbank</title>
</svelte:head>

<div bind:clientWidth={room}>
  <h1 class="mb-4 text-xl font-semibold">{run?.name ?? t("run.title")}</h1>

  {#if loading && !run}
    <p class="text-muted">{t("common.loading")}</p>
  {:else if run}
    <div class={{ "grid grid-cols-[minmax(0,1fr)_17rem] gap-8": beside }}>
      <div class={{ "col-start-2 row-start-1": beside }}>
        <ProcessOverview {run} {progress} {beside} />
      </div>
      <div class={{ "col-start-1 row-start-1 min-w-0 max-w-3xl": beside }}>
        <dl
          class="mb-8 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm"
        >
          <dt class="text-muted">{t("run.status")}</dt>
          <dd>{runStateLabel(run)}</dd>
          {#if run.completed_at}<dt class="text-muted">{t("run.completed")}</dt>
            <dd>
              <time datetime={run.completed_at} title={run.completed_at}>
                {formatTime(run.completed_at) ?? run.completed_at}
              </time>
            </dd>{/if}
        </dl>

        <section aria-labelledby="steps-heading" class="mb-8">
          <h2 id="steps-heading" class="mb-2 text-lg font-medium">
            {t("run.steps")}
          </h2>
          {#if progress}<RunSteps
              startedAt={run.started_at}
              {progress}
              tasks={myTasks}
              {proxies}
              {rows}
              onSubmitted={submitted}
              onStale={load}
              onSendBack={confirmSendBack}
              onUndo={confirmUndo}
              onClose={confirmClose}
            />{/if}
        </section>

        {#if me && run.starter_id === me.id}
          <form onsubmit={rename} class="mb-8 space-y-2">
            <div class="flex flex-wrap items-end gap-3">
              <div class="space-y-1">
                <label for="run-name" class="text-sm font-medium">
                  {t("run.newName")}
                </label>
                <input
                  id="run-name"
                  type="text"
                  maxlength="120"
                  bind:value={newName}
                  disabled={renaming}
                  aria-describedby={renameError ? "run-name-error" : undefined}
                  class="rounded-md border border-control bg-surface px-3 py-2 text-fg disabled:opacity-60"
                />
              </div>
              <button
                type="submit"
                disabled={renaming || newName.trim() === ""}
                class="min-h-11 rounded-md border border-control px-4 disabled:opacity-50"
              >
                {renaming ? t("run.saving") : t("run.save")}
              </button>
            </div>
            {#if renameError}<p
                id="run-name-error"
                role="alert"
                class="text-sm text-danger"
              >
                {renameError}
              </p>{/if}
          </form>
        {/if}
        {#if me?.is_admin}<RunCommands {run} onChanged={load} />{/if}
      </div>
    </div>
  {/if}
</div>

<ConfirmDialog bind:pending />
