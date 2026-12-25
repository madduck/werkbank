<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { SvelteMap } from "svelte/reactivity";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { getDefinition, listRuns } from "#lib/api/endpoints";
  import type { RunView } from "#lib/api/types";
  import { t } from "#lib/i18n/i18n.svelte";
  import { subscribe } from "#lib/live/socket";
  import { coalesce } from "#lib/live/updates";
  import { runStatusLabel, runTitle } from "#lib/run-names";
  import { showToast } from "#lib/toast.svelte";

  /** Process name by definition id. A definition never changes, so each one is read once. */
  const processNames = new SvelteMap<string, string>();
  let runs = $state<RunView[]>([]);
  let loading = $state(true);
  /** `?runs=completed` lists completed runs. The default tab lists the others. */
  const completedTab = $derived(
    page.url.searchParams.get("runs") === "completed",
  );
  const shownRuns = $derived(
    runs.filter((r) => (r.status === "completed") === completedTab),
  );

  async function load() {
    loading = true;
    try {
      runs = (await listRuns()).items;
      const unnamed = [...new Set(runs.map((r) => r.definition_id))].filter(
        (id) => !processNames.has(id),
      );
      for (const d of await Promise.all(unnamed.map((id) => getDefinition(id))))
        processNames.set(d.id, d.name);
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      showToast(
        e instanceof ApiError ? e.message : t("runs.loadFailed"),
        "error",
      );
    } finally {
      loading = false;
    }
  }

  /** Any notice may change the run list, so it is read again. */
  const reload = coalesce(load);

  onMount(() => {
    reload();
    return subscribe({ onConnect: reload, onNotice: reload });
  });
</script>

<h1 class="mb-6 text-xl font-semibold">{t("runs.title")}</h1>

<nav
  aria-label={t("runs.lists")}
  class="mb-4 flex gap-x-6 border-b border-border text-sm"
>
  <a
    href="/runs"
    aria-current={completedTab ? undefined : "page"}
    class="-mb-px inline-flex min-h-11 items-center border-b-2 px-1 {completedTab
      ? 'border-transparent text-muted'
      : 'border-accent font-medium'}"
  >
    {t("runs.current")}
  </a>
  <a
    href="/runs?runs=completed"
    aria-current={completedTab ? "page" : undefined}
    class="-mb-px inline-flex min-h-11 items-center border-b-2 px-1 {completedTab
      ? 'border-accent font-medium'
      : 'border-transparent text-muted'}"
  >
    {t("runs.completed")}
  </a>
</nav>

{#if shownRuns.length === 0 && !loading}
  <p class="text-muted">
    {completedTab ? t("runs.noCompleted") : t("runs.noCurrent")}
  </p>
{:else}
  <ul>
    {#each shownRuns as r (r.id)}
      <li
        class="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-border py-3"
      >
        <a href="/runs/{r.id}" class="underline underline-offset-2">
          {runTitle(r, processNames.get(r.definition_id))}
        </a>
        <span class="text-sm text-muted">
          {runStatusLabel(r.status)}{r.active_steps.length
            ? ` · ${r.active_steps.map((s) => s.name ?? s.id).join(", ")}`
            : ""}
        </span>
      </li>
    {/each}
  </ul>
{/if}
