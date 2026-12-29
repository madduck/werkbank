<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import {
    getDeliverables,
    getProgress,
    getRun,
    getTask,
    submitTask,
  } from "#lib/api/endpoints";
  import { attemptFor, type Attempt } from "#lib/api/idempotency";
  import { AFTERWARDS, dueText, isOverdue } from "#lib/deadline";
  import type { MessageKey } from "#lib/i18n/en";
  import { t } from "#lib/i18n/i18n.svelte";
  import { runStatusLabel } from "#lib/run-names";
  import ConfirmDialog, { type Pending } from "#lib/admin/ConfirmDialog.svelte";
  import FieldValue from "#lib/FieldValue.svelte";
  import { focusAfterRefusal } from "#lib/forms/focus";
  import FormRenderer from "#lib/forms/FormRenderer.svelte";
  import ProcessOverview from "#lib/ProcessOverview.svelte";
  import { overviewMarks } from "#lib/bpmn/overview";
  import {
    buildData,
    earlierValues,
    initialValues,
    parseForm,
    type ParsedForm,
  } from "#lib/forms/schema";
  import { taskInputs, type TaskInput } from "#lib/task-inputs";
  import { showToast } from "#lib/toast.svelte";
  import type {
    RunProgress,
    RunView,
    Submission,
    TaskView,
    Shortfall,
  } from "#lib/api/types";

  let task = $state<TaskView | null>(null);
  let run = $state<RunView | null>(null);
  let progress = $state<RunProgress | null>(null);
  const marks = $derived(progress ? overviewMarks(progress) : {});
  let inputs = $state<TaskInput[]>([]);
  let form = $state<ParsedForm | null>(null);
  let values = $state<Record<string, unknown>>({});
  let errors = $state<Record<string, string>>({});
  let failed = $state(false);
  let busy = $state(false);
  let formElement = $state<HTMLFormElement>();
  let heading = $state<HTMLElement>();
  let attempt: Attempt | null = null;
  let pending = $state<Pending | null>(null);

  const UNAPPROVED: Record<Shortfall, MessageKey> = {
    veto: "task.blocked",
    expired: "task.fellShort",
    deadline: "task.outOfTime",
  };

  /** Why the engine refused a submission with 409 (engine ADR-0073). */
  const conflicts: Record<string, MessageKey> = {
    stale_revision: "task.conflictStale",
    already_submitted: "task.conflictSubmitted",
    activation_closed: "task.conflictClosed",
    deadline_passed: "task.conflictLate",
    run_not_running: "task.conflictEnded",
    too_few_actors: "task.tooFew",
  };

  async function load() {
    try {
      const next = await getTask(page.params.id ?? "");
      form = parseForm(next.form);
      if (task?.id !== next.id)
        values = next.previous
          ? earlierValues(form, next.previous, next.candidates)
          : initialValues(form);
      task = next;
      // Reload the run too, so a conflict shows where the run stands now.
      [run, progress] = await Promise.all([
        getRun(next.run_id).catch(() => null),
        getProgress(next.run_id).catch(() => null),
      ]);
      inputs = await loadInputs(next);
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      failed = true;
      showToast(
        e instanceof ApiError && e.status === 404
          ? t("task.notFound")
          : t("task.loadFailed"),
        "error",
      );
    }
  }

  /** The values of the inputs a waiting task reads. The engine answers only for the assigned actor. */
  async function loadInputs(next: TaskView): Promise<TaskInput[]> {
    if (next.status !== "waiting" || next.inputs.length === 0) return [];
    try {
      return taskInputs(next.inputs, await getDeliverables(next.run_id));
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      showToast(
        e.status === 503 ? t("task.inputsUnavailable") : t("task.inputsFailed"),
        "error",
      );
      return [];
    }
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!task || !form?.ok) return;
    await send(
      { head_seq: task.head_seq, data: buildData(form.fields, values) },
      task.done_label ?? t("task.doneDefault"),
    );
  }

  /** Asks before the person blocks the step or abstains. Neither sends the form. */
  function confirmDecline(choice: "veto" | "note") {
    if (!task) return;
    const { head_seq } = task;
    const step = task.step_name ?? t("task.fallbackName");
    const blocking = choice === "veto";
    pending = {
      title: t(blocking ? "task.block.title" : "task.abstain.title", { step }),
      message: t(blocking ? "task.block.message" : "task.abstain.message"),
      confirmLabel: t(blocking ? "task.block.confirm" : "task.abstain.confirm"),
      reasonLabel: t(blocking ? "task.block.reason" : "task.abstain.reason"),
      reasonOptional: !blocking,
      run: async (reason) => {
        await send(
          { head_seq, choice, ...(reason ? { reason } : {}), data: {} },
          t(blocking ? "task.block.done" : "task.abstain.done"),
        );
        return true;
      },
    };
  }

  async function send(body: Submission, done: string) {
    if (!task) return;
    attempt = attemptFor(attempt, JSON.stringify(body));
    busy = true;
    errors = {};
    try {
      await submitTask(task.id, body, attempt.key);
      attempt = null;
      return await goto(`/?done=${encodeURIComponent(done)}`);
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      if (e instanceof ApiError && e.fields) {
        errors = e.fields;
        showToast(t("common.fixFields"), "error");
      } else if (e instanceof ApiError && e.status === 409) {
        showToast(t(conflicts[e.problem ?? ""] ?? "task.conflict"), "error");
        await load();
      } else if (e instanceof ApiError && e.status === 403) {
        showToast(t("task.notActor"), "error");
      } else {
        showToast(
          e instanceof ApiError ? e.message : t("task.failed"),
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

  onMount(load);
</script>

<svelte:head>
  <title>{task?.step_name ?? t("task.fallbackName")} · Werkbank</title>
</svelte:head>

{#if !task}
  {#if !failed}<p class="text-muted">{t("common.loading")}</p>{/if}
{:else}
  {let due = $derived(
    task.status === "waiting" ? dueText(task.deadline_at) : null,
  )}
  <h1 bind:this={heading} tabindex="-1" class="text-xl font-semibold">
    {task.step_name ?? t("task.fallbackName")}
  </h1>
  {#if run}<p class="mt-1 text-sm text-muted">
      {t("task.runLine", {
        id: run.id.slice(0, 8),
        status: runStatusLabel(run.status),
      })}
    </p>{/if}
  {#if due}<p
      class={[
        "mt-1 text-sm first-letter:uppercase",
        isOverdue(task.deadline_at) ? "text-danger" : "text-muted",
      ]}
    >
      {due}
    </p>{/if}
  {#if task.status === "waiting" && task.next_escalation}<p
      class="mt-1 text-sm text-muted"
    >
      {t(AFTERWARDS[task.next_escalation])}
    </p>{/if}
  {#if task.status === "waiting" && task.handed_over}<p class="mt-4">
      {t("task.handedOver")}
    </p>{/if}

  {#if task.returned && task.status === "waiting"}
    <section
      aria-labelledby="returned-heading"
      class="mt-6 space-y-1 rounded-md border border-accent p-4"
    >
      <h2 id="returned-heading" class="font-medium">
        {t("task.returned", { name: task.returned.by.display_name })}
      </h2>
      {#if task.returned.reason}<p class="whitespace-pre-wrap break-words">
          {task.returned.reason}
        </p>{/if}
      {#if task.previous}<p class="text-sm text-muted">
          {t("task.previous")}
        </p>{/if}
    </section>
  {/if}

  {#if task.unapproved && task.status === "waiting"}
    <section
      aria-labelledby="unapproved-heading"
      class="mt-6 space-y-2 rounded-md border border-accent p-4"
    >
      <h2 id="unapproved-heading" class="font-medium">
        {t(UNAPPROVED[task.unapproved.outcome], {
          step: task.unapproved.step_name ?? task.unapproved.step_id,
        })}
      </h2>
      {#if task.unapproved.answers.length > 0}
        <dl class="space-y-2">
          {#each task.unapproved.answers as answer (answer.by.id)}
            <div>
              <dt class="text-sm text-muted">
                {t(
                  answer.choice === "veto"
                    ? "run.step.vetoed"
                    : "run.step.abstained",
                  { name: answer.by.display_name },
                )}
              </dt>
              <dd class="whitespace-pre-wrap break-words">
                {answer.reason ?? t("task.noReason")}
              </dd>
            </div>
          {/each}
        </dl>
      {/if}
      {#if task.previous}<p class="text-sm text-muted">
          {t("task.previous")}
        </p>{/if}
    </section>
  {/if}

  {#if inputs.length > 0}
    <section class="mt-6" aria-labelledby="inputs-heading">
      <h2 id="inputs-heading" class="text-lg font-medium">
        {t("task.inputs")}
      </h2>
      <p class="mt-1 text-sm text-muted">{t("task.inputsHint")}</p>
      <dl class="mt-3 space-y-3 text-sm">
        {#each inputs as input (`${input.step}/${input.field}`)}
          <div>
            <dt class="text-muted">{input.heading}</dt>
            <dd class="whitespace-pre-wrap break-words">
              <FieldValue value={input.value} link={input.link} />
            </dd>
          </div>
        {/each}
      </dl>
    </section>
  {/if}

  {#if task.status !== "waiting"}
    <p class="mt-4 text-muted">{t("task.notWaiting")}</p>
  {:else if form && !form.ok}
    <p role="alert" class="mt-4 text-danger">
      {t("task.useCli", { reason: form.reason })}
    </p>
  {:else}
    <form bind:this={formElement} onsubmit={submit} class="mt-6 space-y-6">
      {#if form?.ok}
        <FormRenderer
          fields={form.fields}
          bind:values
          {errors}
          disabled={busy}
          candidates={task.candidates}
          zone={task.time_zone}
        />
      {/if}
      <button
        type="submit"
        disabled={busy}
        class="min-h-11 rounded-md bg-accent px-4 py-2 font-medium text-surface disabled:opacity-50"
      >
        {busy ? t("task.submitting") : (task.action_label ?? t("task.submit"))}
      </button>
    </form>
  {/if}
  {#if task.status === "waiting" && (task.can_block || task.can_abstain)}
    <div class="mt-3 flex flex-wrap gap-3">
      {#if task.can_abstain}
        <button
          type="button"
          disabled={busy}
          onclick={() => confirmDecline("note")}
          class="min-h-11 rounded-md border border-control px-4 disabled:opacity-50"
        >
          {t("task.abstain.button")}
        </button>
      {/if}
      {#if task.can_block}
        <button
          type="button"
          disabled={busy}
          onclick={() => confirmDecline("veto")}
          class="min-h-11 rounded-md border border-control px-4 disabled:opacity-50"
        >
          {t("task.block.button")}
        </button>
      {/if}
    </div>
  {/if}
{/if}
{#if run && progress}
  <section aria-labelledby="overview-heading" class="mt-10">
    <h2 id="overview-heading" class="mb-2 text-lg font-medium">
      {t("run.overview.heading")}
    </h2>
    <ProcessOverview definitionId={run.definition_id} {marks} />
  </section>
{/if}
<ConfirmDialog bind:pending />
