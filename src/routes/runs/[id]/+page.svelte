<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import {
    getDeliverables,
    getMe,
    getRun,
    listWaitingInRun,
    renameRun,
  } from "#lib/api/endpoints";
  import { attemptFor, type Attempt } from "#lib/api/idempotency";
  import { toRows, type DeliverableRow } from "#lib/deliverables";
  import { formatTime } from "#lib/time";
  import { t } from "#lib/i18n/i18n.svelte";
  import { runStatusLabel } from "#lib/run-names";
  import FieldValue from "#lib/FieldValue.svelte";
  import { mustClear } from "#lib/session-scope";
  import { subscribe } from "#lib/live/socket";
  import { showToast } from "#lib/toast.svelte";
  import { coalesce, shouldReadRun } from "#lib/live/updates";
  import type { CurrentUser, RunView, TaskView } from "#lib/api/types";

  let run = $state<RunView | null>(null);
  /** The caller's waiting tasks in this run, by step. Each open step links to its task. */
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
      run = await getRun(page.params.id ?? "");
      myTasks = await listWaitingInRun(page.params.id ?? "");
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
    <dd>{runStatusLabel(run.status)}</dd>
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

  <section aria-labelledby="steps-heading" class="mb-8">
    <h2 id="steps-heading" class="mb-2 text-lg font-medium">
      {t("run.openSteps")}
    </h2>
    {#if run.active_steps.length === 0}
      <p class="text-muted">{t("run.noOpenSteps")}</p>
    {:else}
      <ul class="space-y-3">
        {#each run.active_steps as step (step.id)}
          {let mine = $derived(myTasks.find((t) => t.step_id === step.id))}
          <li class="border-b border-border pb-3">
            {#if mine}
              <a
                href={`/tasks/${mine.id}`}
                class="inline-flex min-h-11 items-center font-medium underline"
              >
                {step.name ?? step.id}
              </a>
            {:else}
              <p class="font-medium">{step.name ?? step.id}</p>
            {/if}
            {#if step.waiting_on.length}
              <p class="text-sm text-muted">
                {t("run.waitingOn", {
                  names: step.waiting_on.map((p) => p.display_name).join(", "),
                })}
              </p>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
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
