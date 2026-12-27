<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { startRun } from "#lib/api/endpoints";
  import { attemptFor, type Attempt } from "#lib/api/idempotency";
  import type { DefinitionView } from "#lib/api/types";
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
  let formElement = $state<HTMLFormElement>();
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
      return await goto(`${runsPath}/${run.id}`);
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      if (e instanceof ApiError && e.fields) {
        errors = e.fields;
        showToast(t("common.fixFields"), "error");
      } else if (e instanceof ApiError && e.status === 403) {
        showToast(t("start.notAllowed"), "error");
      } else if (e instanceof ApiError && e.status === 409) {
        showToast(
          t(e.problem === "too_few_actors" ? "start.tooFew" : "start.conflict"),
          "error",
        );
      } else {
        showToast(
          e instanceof ApiError ? e.message : t("start.failed"),
          "error",
        );
      }
    } finally {
      busy = false;
    }
    await focusAfterRefusal(() => formElement);
  }
</script>

<form bind:this={formElement} onsubmit={start} class="space-y-6">
  <div class="space-y-1">
    <label for="start-name" class="text-sm font-medium">
      {t("start.name")}
    </label>
    <input
      id="start-name"
      type="text"
      maxlength="120"
      bind:value={name}
      disabled={busy}
      aria-describedby={errors.name ? "start-name-error" : undefined}
      aria-invalid={errors.name ? true : undefined}
      class="min-h-11 w-full rounded-md border border-control bg-surface px-3 py-2 text-fg disabled:opacity-60"
    />
    {#if errors.name}
      <p id="start-name-error" role="alert" class="text-sm text-danger">
        {describeFieldError(errors.name)}
      </p>
    {/if}
  </div>
  {#if form && !form.ok}
    <p role="alert" class="text-danger">
      {t("start.cli", { reason: form.reason })}
    </p>
  {:else if form?.ok}
    <FormRenderer
      fields={form.fields}
      bind:values
      {errors}
      disabled={busy}
      candidates={definition.candidates}
      zone={definition.time_zone}
    />
  {/if}
  {#if !form || form.ok}
    <button
      type="submit"
      disabled={busy}
      class="min-h-11 rounded-md bg-accent px-4 font-medium text-surface disabled:opacity-50"
    >
      {busy ? t("start.starting") : t("start.submit")}
    </button>
  {/if}
</form>
