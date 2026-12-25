<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { startRun } from "#lib/api/endpoints";
  import { attemptFor, type Attempt } from "#lib/api/idempotency";
  import type { DefinitionView } from "#lib/api/types";
  import FormRenderer from "#lib/forms/FormRenderer.svelte";
  import {
    buildData,
    describeFieldError,
    initialValues,
    parseForm,
  } from "#lib/forms/schema";
  import { showToast } from "#lib/toast.svelte";

  /** `runsPath` is where the started run opens, such as `/runs`. */
  let {
    definition,
    runsPath,
  }: { definition: DefinitionView; runsPath: "/runs" | "/admin/runs" } =
    $props();

  const form = $derived(parseForm(definition.start_form));
  let name = $state("");
  let values = $state(untrack(() => initialValues(form)));
  let errors = $state<Record<string, string>>({});
  let busy = $state(false);
  let attempt: Attempt | null = null;

  async function start(event: SubmitEvent) {
    event.preventDefault();
    if (form && !form.ok) return;
    const trimmed = name.trim();
    const body = {
      definition_id: definition.id,
      kickoff: form?.ok ? buildData(form.fields, values) : {},
      ...(trimmed ? { name: trimmed } : {}),
    };
    attempt = attemptFor(attempt, JSON.stringify(body));
    busy = true;
    errors = {};
    try {
      const run = await startRun(body, attempt.key);
      attempt = null;
      await goto(`${runsPath}/${run.id}`);
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      if (e instanceof ApiError && e.fields) {
        errors = e.fields;
        showToast("Please fix the highlighted fields.", "error");
      } else if (e instanceof ApiError && e.status === 403) {
        showToast("You are not allowed to start this definition.", "error");
      } else if (e instanceof ApiError && e.status === 409) {
        showToast(
          "This submission conflicts with an earlier one. Check the form and start again.",
          "error",
        );
      } else {
        showToast(
          e instanceof ApiError
            ? e.message
            : "Could not start the run. Try again.",
          "error",
        );
      }
    } finally {
      busy = false;
    }
  }
</script>

<form onsubmit={start} class="space-y-6">
  <div class="space-y-1">
    <label for="start-name" class="text-sm font-medium">Name (optional)</label>
    <input
      id="start-name"
      type="text"
      maxlength="120"
      bind:value={name}
      disabled={busy}
      aria-describedby={errors.name ? "start-name-error" : undefined}
      class="w-full rounded-md border border-border bg-surface px-3 py-2 text-fg disabled:opacity-60"
    />
    {#if errors.name}
      <p id="start-name-error" role="alert" class="text-sm text-danger">
        {describeFieldError(errors.name)}
      </p>
    {/if}
  </div>
  {#if form && !form.ok}
    <p role="alert" class="text-danger">
      {form.reason} Start this definition with the CLI.
    </p>
  {:else if form?.ok}
    <FormRenderer
      fields={form.fields}
      bind:values
      {errors}
      disabled={busy}
      candidates={definition.candidates}
    />
  {/if}
  {#if !form || form.ok}
    <button
      type="submit"
      disabled={busy}
      class="min-h-11 rounded-md bg-accent px-4 font-medium text-surface disabled:opacity-50"
    >
      {busy ? "Starting…" : "Start run"}
    </button>
  {/if}
</form>
