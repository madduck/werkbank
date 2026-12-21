<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { ApiError, AuthRequiredError } from '#lib/api/client';
  import { redirectToLogin } from '#lib/api/auth';
  import { getDefinition, startRun } from '#lib/api/endpoints';
  import { attemptFor, type Attempt } from '#lib/api/idempotency';
  import FormRenderer from '#lib/forms/FormRenderer.svelte';
  import { buildData, parseForm, type ParsedForm } from '#lib/forms/schema';
  import type { DefinitionView } from '#lib/api/types';

  let definition = $state<DefinitionView | null>(null);
  let form = $state<ParsedForm | null>(null);
  let values = $state<Record<string, unknown>>({});
  let errors = $state<Record<string, string>>({});
  let notice = $state('');
  let loadError = $state('');
  let busy = $state(false);
  let attempt: Attempt | null = null;

  onMount(async () => {
    try {
      const next = await getDefinition(page.params.id ?? '');
      definition = next;
      form = parseForm(next.start_form);
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      loadError =
        e instanceof ApiError && e.status === 404 ? 'This definition was not found.' : 'Could not load this definition.';
    }
  });

  async function start(event: SubmitEvent) {
    event.preventDefault();
    if (!definition || (form && !form.ok)) return;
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
      await goto(`/admin/runs/${run.id}`);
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

{#if loadError}
  <p role="alert" class="text-danger">{loadError}</p>
{:else if !definition}
  <p class="text-muted">Loading…</p>
{:else}
  <h2 class="text-lg font-medium">{definition.name} · version {definition.version}</h2>
  <dl class="mt-3 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
    <dt class="text-muted">Start</dt>
    <dd>{definition.start_kind}{definition.start_ref ? ` · ${definition.start_ref}` : ''}</dd>
    <dt class="text-muted">Bundle</dt>
    <dd class="font-mono">{definition.bundle_hash.slice(0, 12)}</dd>
    <dt class="text-muted">Participants</dt>
    <dd>
      {#if Object.keys(definition.participants).length === 0}
        None declared
      {:else}
        <ul>
          {#each Object.entries(definition.participants) as [name, kind] (name)}
            <li>{name} <span class="text-muted">({kind})</span></li>
          {/each}
        </ul>
      {/if}
    </dd>
  </dl>

  <section class="mt-8" aria-labelledby="start-heading">
    <h3 id="start-heading" class="mb-3 font-medium">Start a run</h3>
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
  </section>
{/if}
