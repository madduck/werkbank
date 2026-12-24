<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { getDefinition } from "#lib/api/endpoints";
  import type { DefinitionView } from "#lib/api/types";
  import StartRunForm from "#lib/StartRunForm.svelte";
  import { showToast } from "#lib/toast.svelte";

  let definition = $state<DefinitionView | null>(null);
  let failed = $state(false);

  onMount(async () => {
    try {
      definition = await getDefinition(page.params.id ?? "");
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      failed = true;
      showToast(
        e instanceof ApiError && e.status === 404
          ? "This process was not found."
          : "Could not load this process.",
        "error",
      );
    }
  });
</script>

{#if definition}
  <h1 class="mb-6 text-xl font-semibold">Start {definition.name}</h1>
  <StartRunForm {definition} runsPath="/runs" />
{:else if !failed}
  <p class="text-muted">Loading…</p>
{/if}
