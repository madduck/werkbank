<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import {
    getDeliverables,
    getRun,
    getTask,
    submitTask,
  } from "#lib/api/endpoints";
  import { attemptFor, type Attempt } from "#lib/api/idempotency";
  import { formatDeadline } from "#lib/deadline";
  import FormRenderer from "#lib/forms/FormRenderer.svelte";
  import {
    buildData,
    initialValues,
    parseForm,
    type ParsedForm,
  } from "#lib/forms/schema";
  import { taskInputs, type TaskInput } from "#lib/task-inputs";
  import { showToast } from "#lib/toast.svelte";
  import type { RunView, TaskView } from "#lib/api/types";

  let task = $state<TaskView | null>(null);
  let run = $state<RunView | null>(null);
  let inputs = $state<TaskInput[]>([]);
  let form = $state<ParsedForm | null>(null);
  let values = $state<Record<string, unknown>>({});
  let errors = $state<Record<string, string>>({});
  let failed = $state(false);
  let busy = $state(false);
  let attempt: Attempt | null = null;

  async function load() {
    try {
      const next = await getTask(page.params.id ?? "");
      form = parseForm(next.form);
      if (task?.id !== next.id) values = initialValues(form);
      task = next;
      // Reload the run too, so a conflict shows where the run stands now.
      run = await getRun(next.run_id).catch(() => null);
      inputs = await loadInputs(next);
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      failed = true;
      showToast(
        e instanceof ApiError && e.status === 404
          ? "This task was not found, or you cannot see it."
          : "Could not load this task.",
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
        e.status === 503
          ? "The inputs are temporarily unavailable. Try again shortly."
          : "Could not load the inputs for this task.",
        "error",
      );
      return [];
    }
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!task || !form?.ok) return;
    const body = {
      head_seq: task.head_seq,
      data: buildData(form.fields, values),
    };
    attempt = attemptFor(attempt, JSON.stringify(body));
    busy = true;
    errors = {};
    try {
      await submitTask(task.id, body, attempt.key);
      attempt = null;
      await goto(
        `/?done=${encodeURIComponent(task.done_label ?? "Submitted.")}`,
      );
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      if (e instanceof ApiError && e.fields) {
        errors = e.fields;
        showToast("Please fix the highlighted fields.", "error");
      } else if (e instanceof ApiError && e.status === 409) {
        showToast(
          "The task changed, or this submission conflicts with an earlier one. It has been reloaded; check it and submit again.",
          "error",
        );
        await load();
      } else if (e instanceof ApiError && e.status === 403) {
        showToast("You are not an actor on this task.", "error");
      } else {
        showToast(
          e instanceof ApiError ? e.message : "Submission failed. Try again.",
          "error",
        );
      }
    } finally {
      busy = false;
    }
  }

  onMount(load);
</script>

{#if !task}
  {#if !failed}<p class="text-muted">Loading…</p>{/if}
{:else}
  {let due = $derived(formatDeadline(task.deadline_at))}
  <h1 class="text-xl font-semibold">{task.step_name ?? "Task"}</h1>
  {#if run}<p class="mt-1 text-sm text-muted">
      Run {run.id.slice(0, 8)} · {run.status}
    </p>{/if}
  {#if due}<p class="mt-1 text-sm text-muted">Due {due}</p>{/if}

  {#if inputs.length > 0}
    <section class="mt-6" aria-labelledby="inputs-heading">
      <h2 id="inputs-heading" class="text-lg font-medium">Inputs</h2>
      <p class="mt-1 text-sm text-muted">
        Earlier answers, for reading only. They are not filled into the form.
      </p>
      <dl class="mt-3 space-y-3 text-sm">
        {#each inputs as input (`${input.step}/${input.field}`)}
          <div>
            <dt class="text-muted">{input.heading}</dt>
            <dd class="whitespace-pre-wrap break-words">{input.value}</dd>
          </div>
        {/each}
      </dl>
    </section>
  {/if}

  {#if task.status !== "waiting"}
    <p class="mt-4 text-muted">This task is no longer waiting for you.</p>
  {:else if form && !form.ok}
    <p role="alert" class="mt-4 text-danger">
      {form.reason} Submit this step with the CLI: prozesswerk tasks submit.
    </p>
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
      <button
        type="submit"
        disabled={busy}
        class="rounded-md bg-accent px-4 py-2 font-medium text-surface disabled:opacity-50"
      >
        {busy ? "Submitting…" : (task.action_label ?? "Submit")}
      </button>
    </form>
  {/if}
{/if}
