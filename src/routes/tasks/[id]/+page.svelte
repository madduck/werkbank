<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { getTask } from "#lib/api/endpoints";
  import { t } from "#lib/i18n/i18n.svelte";
  import { showToast } from "#lib/toast.svelte";

  let failed = $state(false);

  // A task is a step of a run, so its address leads to that step on the page of the run.
  onMount(async () => {
    try {
      const { run_id, activation_id } = await getTask(page.params.id ?? "");
      await goto(`/runs/${run_id}#${activation_id}`, { replace: true });
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      failed = true;
      showToast(
        e instanceof ApiError && e.status === 404
          ? t("task.notFound")
          : t("task.loadFailed"),
        "error",
      );
    }
  });
</script>

<svelte:head>
  <title>{t("task.fallbackName")} · Werkbank</title>
</svelte:head>

{#if !failed}<p class="text-muted">{t("common.loading")}</p>{/if}
