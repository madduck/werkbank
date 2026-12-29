<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import {
    closeVote,
    getDeliverables,
    getMe,
    getProgress,
    getRun,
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
  import FieldValue from "#lib/FieldValue.svelte";
  import { mustClear } from "#lib/session-scope";
  import { subscribe } from "#lib/live/socket";
  import { showToast } from "#lib/toast.svelte";
  import { coalesce, shouldReadRun } from "#lib/live/updates";
  import ConfirmDialog, { type Pending } from "#lib/admin/ConfirmDialog.svelte";
  import type { MessageKey } from "#lib/i18n/en";
  import { closingText } from "#lib/tally";
  import RunSteps from "#lib/RunSteps.svelte";
  import ProcessOverview from "#lib/ProcessOverview.svelte";
  import { overviewMarks } from "#lib/bpmn/overview";
  import type {
    ActivationView,
    CurrentUser,
    RevertView,
    RunProgress,
    RunView,
    TaskView,
  } from "#lib/api/types";

  let run = $state<RunView | null>(null);
  let progress = $state<RunProgress | null>(null);
  /** The caller's waiting tasks in this run. Each open step links to its task. */
  let myTasks = $state<TaskView[]>([]);
  let me = $state<CurrentUser | null>(null);
  let newName = $state("");
  let renameError = $state("");
  let renaming = $state(false);
  let attempt: Attempt | null = null;
  let rows = $state<DeliverableRow[]>([]);
  /** The user whose reference data is on screen. Changing user clears it. */
  let loadedFor = $state<string | null>(null);
  let loading = $state(true);
  const marks = $derived(progress ? overviewMarks(progress) : {});

  function fail(e: unknown): void {
    if (e instanceof AuthRequiredError) return redirectToLogin();
    showToast(
      e instanceof ApiError && e.status === 404
        ? t("run.notFound")
        : t("run.loadFailed"),
      "error",
    );
  }

  async function load() {
    loading = true;
    try {
      const who = await getMe();
      me = who;
      if (mustClear(loadedFor, who.id)) {
        rows = [];
      }
      loadedFor = who.id;
      const id = page.params.id ?? "";
      [run, progress, myTasks] = await Promise.all([
        getRun(id),
        getProgress(id),
        listWaitingInRun(id),
      ]);
      await loadDeliverables();
    } catch (e) {
      fail(e);
    } finally {
      loading = false;
    }
  }

  async function loadDeliverables() {
    try {
      rows = toRows(await getDeliverables(page.params.id ?? ""));
    } catch (e) {
      rows = [];
      if (e instanceof AuthRequiredError) return redirectToLogin();
      // The engine answers 404 for a run the caller cannot see (ADR-0074). Show no reference data.
      if (e instanceof ApiError && e.status === 404) return;
      if (e instanceof ApiError && e.status === 403) {
        showToast(t("run.refForbidden"), "error");
      } else if (e instanceof ApiError && e.status === 503) {
        showToast(t("run.refUnavailable"), "error");
      } else {
        showToast(t("run.refFailed"), "error");
      }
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

  const reload = coalesce(load);

  onMount(() => {
    reload();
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

<h1 class="mb-4 text-xl font-semibold">{t("run.title")}</h1>

{#if loading && !run}
  <p class="text-muted">{t("common.loading")}</p>
{:else if run}
  <dl class="mb-8 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
    <dt class="text-muted">{t("run.name")}</dt>
    <dd>{run.name ?? t("run.noName")}</dd>
    <dt class="text-muted">{t("run.status")}</dt>
    <dd>{runStateLabel(run)}</dd>
    <dt class="text-muted">{t("run.started")}</dt>
    <dd>
      <time datetime={run.started_at} title={run.started_at}>
        {formatTime(run.started_at) ?? run.started_at}
      </time>
    </dd>
    {#if run.completed_at}<dt class="text-muted">{t("run.completed")}</dt>
      <dd>
        <time datetime={run.completed_at} title={run.completed_at}>
          {formatTime(run.completed_at) ?? run.completed_at}
        </time>
      </dd>{/if}
  </dl>

  <section aria-labelledby="overview-heading" class="mb-8">
    <h2 id="overview-heading" class="mb-2 text-lg font-medium">
      {t("run.overview.heading")}
    </h2>
    <ProcessOverview definitionId={run.definition_id} {marks} />
  </section>

  <section aria-labelledby="steps-heading" class="mb-8">
    <h2 id="steps-heading" class="mb-2 text-lg font-medium">
      {t("run.steps")}
    </h2>
    {#if progress}<RunSteps
        {progress}
        tasks={myTasks}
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

  <section aria-labelledby="ref-heading">
    <h2 id="ref-heading" class="mb-1 text-lg font-medium">
      {t("run.refTitle")}
    </h2>
    <p class="mb-4 text-sm text-muted">{t("run.refHint")}</p>

    {#if rows.length === 0}
      <p class="text-muted">{t("run.nothingToShow")}</p>
    {:else}
      {#each rows as row (row.step)}
        <div class="mb-4 border-b border-border pb-3">
          <h3 class="text-sm font-medium">{row.name}</h3>
          {#if !row.present}
            <p class="text-sm text-muted">{t("run.noRecord")}</p>
          {:else}
            <dl
              class="mt-1 grid grid-cols-[fit-content(50%)_1fr] gap-x-4 gap-y-1 text-sm"
            >
              {#each row.fields as { label, value, link }, i (i)}
                <dt class="break-words text-muted">{label}</dt>
                <dd class="whitespace-pre-wrap break-words">
                  <FieldValue {value} {link} />
                </dd>
              {/each}
            </dl>
          {/if}
        </div>
      {/each}
    {/if}
  </section>
{/if}

<ConfirmDialog bind:pending />
