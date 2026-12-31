<script lang="ts">
  import { untrack } from "svelte";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { submitTask } from "#lib/api/endpoints";
  import { attemptFor, type Attempt } from "#lib/api/idempotency";
  import type { RunTaskView } from "#lib/api/types";
  import { focusAfterRefusal } from "#lib/forms/focus";
  import FormRenderer from "#lib/forms/FormRenderer.svelte";
  import {
    buildData,
    describeFieldError,
    initialValues,
    parseForm,
  } from "#lib/forms/schema";
  import { t } from "#lib/i18n/i18n.svelte";
  import { showToast } from "#lib/toast.svelte";

  /**
   * Records a step as completed for its assignee. The form opens only on request, so that nobody
   * takes it for a task of their own. The engine names this administrator and the assignee in the
   * history. No token or credential of the assignee is used (ADR-0083).
   */
  let {
    task,
    onSubmitted,
    onStale,
  }: {
    task: RunTaskView;
    onSubmitted: (task: RunTaskView) => Promise<void>;
    onStale: () => Promise<void>;
  } = $props();

  // A run keeps its version of the process, so the form of a task never changes.
  const form = untrack(() => parseForm(task.form));
  let open = $state(false);
  let values = $state<Record<string, unknown>>(initialValues(form));
  let reason = $state("");
  let errors = $state<Record<string, string>>({});
  let busy = $state(false);
  let formElement = $state<HTMLFormElement>();
  let attempt: Attempt | null = null;
  const uid = $props.id();

  function start() {
    values = initialValues(form);
    reason = "";
    errors = {};
    open = true;
  }

  async function record(event: SubmitEvent) {
    event.preventDefault();
    if (!form.ok) return;
    const sent = task;
    const body = {
      head_seq: sent.head_seq,
      data: buildData(form.fields, values),
      reason: reason.trim(),
    };
    attempt = attemptFor(attempt, JSON.stringify(body));
    busy = true;
    errors = {};
    try {
      await submitTask(sent.id, body, attempt.key);
      attempt = null;
      showToast(t("adminRun.recorded", { name: sent.actor.display_name }));
      return await onSubmitted(sent);
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      if (e instanceof ApiError && e.fields) {
        errors = e.fields;
        showToast(t("common.fixFields"), "error");
      } else if (e instanceof ApiError && e.status === 409) {
        showToast(t("adminRun.conflict"), "error");
        await onStale();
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
      () => document.getElementById(sent.activation_id) ?? undefined,
    );
  }
</script>

{#if !open}
  <button
    type="button"
    onclick={start}
    class="mt-2 me-2 min-h-11 rounded-md border border-control px-3"
  >
    {t("adminRun.record", { name: task.actor.display_name })}
  </button>
{:else}
  <form
    bind:this={formElement}
    onsubmit={record}
    class="mt-3 space-y-4 rounded-md border border-border p-4"
  >
    <p class="text-sm text-muted">
      {t("adminRun.recordExplain", { name: task.actor.display_name })}
    </p>
    {#if form.ok}
      <FormRenderer
        fields={form.fields}
        bind:values
        {errors}
        disabled={busy}
        candidates={task.candidates}
        zone={task.time_zone}
      />
    {:else}
      <p role="alert" class="text-danger">
        {t("adminRun.useCli", { reason: form.reason })}
      </p>
    {/if}
    <div class="space-y-1">
      <label for="{uid}-reason" class="block text-sm font-medium">
        {t("adminRun.reasonLabel")}
      </label>
      <input
        id="{uid}-reason"
        bind:value={reason}
        required
        maxlength="1024"
        disabled={busy}
        aria-describedby={errors.reason ? `${uid}-reason-error` : undefined}
        aria-invalid={errors.reason ? true : undefined}
        class="min-h-11 w-full rounded-md border border-control bg-surface px-3 py-2 text-fg"
      />
      {#if errors.reason}
        <p id="{uid}-reason-error" role="alert" class="text-sm text-danger">
          {describeFieldError(errors.reason)}
        </p>
      {/if}
    </div>
    <div class="flex flex-wrap gap-3">
      <button
        type="submit"
        disabled={busy || !form.ok || !reason.trim()}
        class="min-h-11 rounded-md bg-accent px-4 font-medium text-surface disabled:opacity-50"
      >
        {busy
          ? t("adminRun.recording")
          : t("adminRun.recordFor", { name: task.actor.display_name })}
      </button>
      <button
        type="button"
        disabled={busy}
        onclick={() => (open = false)}
        class="min-h-11 rounded-md border border-control px-4"
      >
        {t("common.cancel")}
      </button>
    </div>
  </form>
{/if}
