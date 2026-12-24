<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import { AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { getMe } from "#lib/api/endpoints";
  import { canEditDefinitions } from "#lib/definitions";
  import { showToast } from "#lib/toast.svelte";

  let { children }: { children: Snippet } = $props();
  let allowed = $state<boolean | null>(null);

  onMount(async () => {
    try {
      allowed = canEditDefinitions(await getMe());
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      showToast("Could not check your access. Try again shortly.", "error");
    }
  });
</script>

{#if allowed === false}
  <p class="text-muted">Designers and administrators only.</p>
{:else if allowed === true}
  {@render children()}
{/if}
