<script lang="ts">
  import { goto } from '$app/navigation';
  import { ApiError, AuthRequiredError } from '#lib/api/client';
  import { redirectToLogin } from '#lib/api/auth';
  import { startRun } from '#lib/api/endpoints';
  import { attemptFor, type Attempt } from '#lib/api/idempotency';
  import type { DefinitionView } from '#lib/api/types';
  import FormRenderer from '#lib/forms/FormRenderer.svelte';
  import { buildData, parseForm } from '#lib/forms/schema';

  /** `runsPath` is where the started run opens, such as `/runs`. */
  let { definition, runsPath }: { definition: DefinitionView; runsPath: '/runs' | '/admin/runs' } = $props();

  const form = $derived(parseForm(definition.start_form));
  let values = $state<Record<string, unknown>>({});
  let errors = $state<Record<string, string>>({});
  let notice = $state('');
  let busy = $state(false);
  let attempt: Attempt | null = null;

  async function start(event: SubmitEvent) {
    event.preventDefault();
    if (form && !form.ok) return;
    const body = {
      definition_id: definition.id,
      kickoff: form?.ok ? buildData(form.fields, values) : {}
    };
    attempt = attemptFor(attempt, JSON.stringify(body));
    busy = true;
    errors = {};
    notice = '';
    try {
      const run = await startRun(body, attempt.key);
      attempt = null;
      await goto(`${runsPath}/${run.id}`);
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      if (e instanceof ApiError && e.fields) {
        errors = e.fields;
        notice = 'Please fix the highlighted fields.';
      } else if (e instanceof ApiError && e.status === 403) {
        notice = 'You are not allowed to start this definition.';
      } else if (e instanceof ApiError && e.status === 409) {
        notice = 'This submission conflicts with an earlier one. Check the form and start again.';
      } else {
        notice = e instanceof ApiError ? e.message : 'Could not start the run. Try again.';
      }
    } finally {
      busy = false;
    }
  }
</script>

<form onsubmit={start} class="space-y-6">
  {#if form && !form.ok}
    <p role="alert" class="text-danger">{form.reason} Start this definition with the CLI.</p>
  {:else if form?.ok}
    <FormRenderer fields={form.fields} bind:values {errors} disabled={busy} />
  {/if}
  {#if notice}<p role="alert" class="text-sm text-danger">{notice}</p>{/if}
  {#if !form || form.ok}
    <button type="submit" disabled={busy} class="min-h-11 rounded-md bg-accent px-4 font-medium text-surface disabled:opacity-50">
      {busy ? 'Starting…' : 'Start run'}
    </button>
  {/if}
</form>
