<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { getDefinition, getDefinitionXml } from "#lib/api/endpoints";
  import type { DefinitionView } from "#lib/api/types";
  import DefinitionEditor from "#lib/bpmn/DefinitionEditor.svelte";
  import { t } from "#lib/i18n/i18n.svelte";
  import { showToast } from "#lib/toast.svelte";

  let opened = $state<{ base: DefinitionView; source: string } | null>(null);
  let failed = $state(false);

  onMount(async () => {
    const id = page.params.id ?? "";
    try {
      const [base, source] = await Promise.all([
        getDefinition(id),
        getDefinitionXml(id),
      ]);
      opened = { base, source };
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      failed = true;
      showToast(
        e instanceof ApiError && e.status === 404
          ? t("designer.notFound")
          : t("designer.loadFailed"),
        "error",
      );
    }
  });
</script>

{#if opened}
  <DefinitionEditor {...opened} />
{:else if !failed}
  <p class="text-muted">{t("common.loading")}</p>
{/if}
