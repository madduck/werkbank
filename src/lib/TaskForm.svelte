<script lang="ts">
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { submitTask } from "#lib/api/endpoints";
  import { attemptFor, type Attempt } from "#lib/api/idempotency";
  import type { Shortfall, Submission, TaskView } from "#lib/api/types";
  import ConfirmDialog, { type Pending } from "#lib/admin/ConfirmDialog.svelte";
  import { focusAfterRefusal } from "#lib/forms/focus";
  import FormRenderer from "#lib/forms/FormRenderer.svelte";
  import {
    buildData,
    earlierValues,
    initialValues,
    parseForm,
  } from "#lib/forms/schema";
  import type { MessageKey } from "#lib/i18n/en";
  import { t } from "#lib/i18n/i18n.svelte";
  import { showToast } from "#lib/toast.svelte";
  import { untrack } from "svelte";

  /**
   * The form of a task that waits for the reader. The page reads the task again when the run
   * changes. That brings a new revision, and leaves what the reader typed.
   */
  let {
    task,
    onSubmitted,
    onStale,
  }: {
    task: TaskView;
    onSubmitted: (task: TaskView) => Promise<void>;
    /** Reads the run again after a conflict. The form is gone if the task no longer waits. */
    onStale: () => Promise<void>;
  } = $props();

  // A run keeps its version of the process, so the form of a task never changes.
  const form = untrack(() => parseForm(task.form));
  let values = $state<Record<string, unknown>>(
    untrack(() =>
      task.previous
        ? earlierValues(form, task.previous, task.candidates)
        : initialValues(form),
    ),
  );
  let errors = $state<Record<string, string>>({});
  let busy = $state(false);
  let formElement = $state<HTMLFormElement>();
  let attempt: Attempt | null = null;
  let pending = $state<Pending | null>(null);
  const uid = $props.id();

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

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!form.ok) return;
    await send(
      { head_seq: task.head_seq, data: buildData(form.fields, values) },
      task.done_label ?? t("task.doneDefault"),
    );
  }

  /** Asks before the person blocks the step or abstains. Neither sends the form. */
  function confirmDecline(choice: "veto" | "note") {
    const step = task.step_name ?? task.step_id;
    const blocking = choice === "veto";
    pending = {
      title: t(blocking ? "task.block.title" : "task.abstain.title", { step }),
      message: t(blocking ? "task.block.message" : "task.abstain.message"),
      confirmLabel: t(blocking ? "task.block.confirm" : "task.abstain.confirm"),
      reasonLabel: t(blocking ? "task.block.reason" : "task.abstain.reason"),
      reasonOptional: !blocking,
      run: async (reason) => {
        await send(
          {
            head_seq: task.head_seq,
            choice,
            ...(reason ? { reason } : {}),
            data: {},
          },
          t(blocking ? "task.block.done" : "task.abstain.done"),
        );
        return true;
      },
    };
  }

  async function send(body: Submission, done: string) {
    const sent = task;
    attempt = attemptFor(attempt, JSON.stringify(body));
    busy = true;
    errors = {};
    try {
      await submitTask(sent.id, body, attempt.key);
      attempt = null;
      showToast(done);
      return await onSubmitted(sent);
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      if (e instanceof ApiError && e.fields) {
        errors = e.fields;
        showToast(t("common.fixFields"), "error");
      } else if (e instanceof ApiError && e.status === 409) {
        showToast(t(conflicts[e.problem ?? ""] ?? "task.conflict"), "error");
        await onStale();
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
      () => document.getElementById(sent.activation_id) ?? undefined,
    );
  }
</script>

<div class="mt-3 space-y-4">
  {#if task.handed_over}<p>{t("task.handedOver")}</p>{/if}

  {#if task.returned}
    <section
      aria-labelledby="{uid}-returned"
      class="space-y-1 rounded-md border border-accent p-4"
    >
      <h4 id="{uid}-returned" class="font-medium">
        {t("task.returned", { name: task.returned.by.display_name })}
      </h4>
      {#if task.returned.reason}<p class="whitespace-pre-wrap break-words">
          {task.returned.reason}
        </p>{/if}
      {#if task.previous}<p class="text-sm text-muted">
          {t("task.previous")}
        </p>{/if}
    </section>
  {/if}

  {#if task.unapproved}
    <section
      aria-labelledby="{uid}-unapproved"
      class="space-y-2 rounded-md border border-accent p-4"
    >
      <h4 id="{uid}-unapproved" class="font-medium">
        {t(UNAPPROVED[task.unapproved.outcome], {
          step: task.unapproved.step_name ?? task.unapproved.step_id,
        })}
      </h4>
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

  {#if !form.ok}
    <p role="alert" class="text-danger">
      {t("task.useCli", { reason: form.reason })}
    </p>
  {:else}
    <form bind:this={formElement} onsubmit={submit} class="space-y-6">
      <FormRenderer
        fields={form.fields}
        bind:values
        {errors}
        disabled={busy}
        candidates={task.candidates}
        zone={task.time_zone}
      />
      <button
        type="submit"
        disabled={busy}
        class="min-h-11 rounded-md bg-accent px-4 py-2 font-medium text-surface disabled:opacity-50"
      >
        {busy ? t("task.submitting") : (task.action_label ?? t("task.submit"))}
      </button>
    </form>
  {/if}
  {#if task.can_block || task.can_abstain}
    <div class="flex flex-wrap gap-3">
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
</div>
<ConfirmDialog bind:pending />
