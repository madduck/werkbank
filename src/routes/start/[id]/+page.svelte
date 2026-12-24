<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { ApiError, AuthRequiredError } from '#lib/api/client';
  import { redirectToLogin } from '#lib/api/auth';
  import { getDefinition } from '#lib/api/endpoints';
  import type { DefinitionView } from '#lib/api/types';
  import StartRunForm from '#lib/StartRunForm.svelte';

  let definition = $state<DefinitionView | null>(null);
  let error = $state('');

  onMount(async () => {
    try {
      definition = await getDefinition(page.params.id ?? '');
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      error =
        e instanceof ApiError && e.status === 404
          ? 'This process was not found.'
          : 'Could not load this process.';
    }
  });
</script>

{#if error}
  <p role="alert" class="text-danger">{error}</p>
{:else if !definition}
  <p class="text-muted">Loading…</p>
{:else}
  <h1 class="mb-6 text-xl font-semibold">Start {definition.name}</h1>
  <StartRunForm {definition} runsPath="/runs" />
{/if}
