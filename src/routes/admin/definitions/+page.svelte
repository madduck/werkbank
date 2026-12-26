<script lang="ts">
  import { onMount } from "svelte";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { listAllDefinitions } from "#lib/api/endpoints";
  import type { DefinitionView } from "#lib/api/types";
  import { t } from "#lib/i18n/i18n.svelte";
  import ProcessIcon from "#lib/ProcessIcon.svelte";
  import { showToast } from "#lib/toast.svelte";

  let definitions = $state<DefinitionView[]>([]);

  onMount(async () => {
    try {
      definitions = await listAllDefinitions();
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      showToast(
        e instanceof ApiError ? e.message : t("definitions.loadFailed"),
        "error",
      );
    }
  });
</script>

{#if definitions.length === 0}
  <p class="text-muted">{t("definitions.none")}</p>
{:else}
  <ul class="space-y-2">
    {#each definitions as d (d.id)}
      <li
        class="flex items-center justify-between gap-3 border-b border-border py-2 text-sm"
      >
        <span class="inline-flex items-center gap-2">
          <ProcessIcon name={d.icon} />
          <span class="font-medium">{d.name}</span>
          <span class="text-muted">
            {t("definitions.listVersion", { version: d.version })}
          </span>
        </span>
        <a
          href={`/admin/definitions/${d.id}`}
          class="inline-flex min-h-11 items-center underline underline-offset-2"
        >
          {t("definitions.inspect")}
        </a>
      </li>
    {/each}
  </ul>
{/if}
