<script lang="ts">
  import { onMount } from "svelte";
  import { AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { listDefinitions } from "#lib/api/endpoints";
  import { appendPage, hasMore } from "#lib/api/paging";
  import type { DefinitionView } from "#lib/api/types";
  import { latestVersions } from "#lib/definitions";
  import { t } from "#lib/i18n/i18n.svelte";
  import ProcessIcon from "#lib/ProcessIcon.svelte";
  import { showToast } from "#lib/toast.svelte";

  let definitions = $state<DefinitionView[]>([]);
  let cursor = $state<string | null>(null);
  let loaded = $state(false);
  const latest = $derived(latestVersions(definitions));

  async function loadMore() {
    try {
      const page = await listDefinitions(cursor);
      definitions = appendPage(definitions, page);
      cursor = page.next_cursor;
      loaded = true;
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      showToast(t("designer.list.loadFailed"), "error");
    }
  }

  onMount(loadMore);
</script>

<svelte:head><title>{t("designer.list.title")} · Werkbank</title></svelte:head>

<div class="mb-6 flex flex-wrap items-center justify-between gap-3">
  <h1 class="text-xl font-semibold">{t("designer.list.title")}</h1>
  <a
    href="/definitions/new"
    class="inline-flex min-h-11 items-center rounded-md border border-control px-4"
  >
    {t("designer.newProcess")}
  </a>
</div>

{#if loaded && latest.length === 0}
  <p class="text-muted">{t("designer.list.none")}</p>
{/if}
<ul class="space-y-2">
  {#each latest as d (d.id)}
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
        href={`/definitions/${d.id}/edit`}
        aria-label={t("designer.editNamed", { name: d.name })}
        class="inline-flex min-h-11 items-center underline underline-offset-2"
      >
        {t("designer.edit")}
      </a>
    </li>
  {/each}
</ul>
{#if hasMore(cursor)}
  <button
    type="button"
    onclick={loadMore}
    class="mt-4 min-h-11 rounded-md border border-control px-4"
  >
    {t("common.showMore")}
  </button>
{/if}
