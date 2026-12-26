<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { SvelteMap } from "svelte/reactivity";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { getDefinition, getMe, listRuns } from "#lib/api/endpoints";
  import { RunList } from "#lib/api/run-list.svelte";
  import { stepLabel } from "#lib/deadline";
  import { t } from "#lib/i18n/i18n.svelte";
  import { subscribe } from "#lib/live/socket";
  import { coalesce } from "#lib/live/updates";
  import { runStatusLabel, runTitle } from "#lib/run-names";
  import { showToast } from "#lib/toast.svelte";

  /** Process name by definition id. A definition never changes, so each one is read once. */
  const processNames = new SvelteMap<string, string>();
  let loading = $state(true);
  /** `?runs=completed` lists completed runs. The default tab lists the others. */
  const completedTab = $derived(
    page.url.searchParams.get("runs") === "completed",
  );
  /** `?team=<group>` keeps runs that wait on a group. A completed run waits on nobody. */
  const team = $derived(
    completedTab ? null : page.url.searchParams.get("team"),
  );
  let groups = $state<string[]>([]);
  /** The user's own groups, and the one in the address if a link named another. */
  const teams = $derived([...new Set(team ? [...groups, team] : groups)]);
  const list = new RunList((cursor) =>
    listRuns(completedTab ? "completed" : "current", cursor, team),
  );

  function chooseTeam(name: string) {
    void goto(name ? `/runs?team=${encodeURIComponent(name)}` : "/runs", {
      reset: false,
    });
  }

  async function nameProcesses() {
    const unnamed = [...new Set(list.runs.map((r) => r.definition_id))].filter(
      (id) => !processNames.has(id),
    );
    for (const d of await Promise.all(unnamed.map((id) => getDefinition(id))))
      processNames.set(d.id, d.name);
  }

  function fail(e: unknown) {
    if (e instanceof AuthRequiredError) return redirectToLogin();
    showToast(
      e instanceof ApiError ? e.message : t("runs.loadFailed"),
      "error",
    );
  }

  async function load() {
    loading = true;
    try {
      await list.load();
      await nameProcesses();
    } catch (e) {
      fail(e);
    } finally {
      loading = false;
    }
  }

  async function more() {
    try {
      await list.more();
      await nameProcesses();
    } catch (e) {
      fail(e);
    }
  }

  /** Any notice may change the run list, so it is read again. */
  const reload = coalesce(load);

  // Changing list starts empty, so runs from the other one do not show under it.
  $effect(() => {
    void [completedTab, team];
    untrack(() => list.clear());
    reload();
  });

  onMount(() => {
    // Without the groups, the list still works. It reports a lost session itself.
    getMe().then(
      (me) => (groups = me.groups),
      () => {},
    );
    return subscribe({ onConnect: reload, onNotice: reload });
  });
</script>

<svelte:head><title>{t("runs.title")} · Werkbank</title></svelte:head>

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

{#if !completedTab && teams.length > 0}
  <label class="mb-4 flex flex-wrap items-center gap-2 text-sm">
    {t("runs.team")}
    <select
      value={team ?? ""}
      onchange={(e) => chooseTeam(e.currentTarget.value)}
      class="min-h-11 max-w-full rounded-md border border-control bg-surface px-3 text-fg"
    >
      <option value="">{t("runs.anyTeam")}</option>
      {#each teams as name (name)}<option value={name}>{name}</option>{/each}
    </select>
  </label>
{/if}

{#if list.runs.length === 0 && !loading}
  <p class="text-muted">
    {completedTab
      ? t("runs.noCompleted")
      : team
        ? t("runs.noTeam", { team })
        : t("runs.noCurrent")}
  </p>
{:else}
  <ul>
    {#each list.runs as r (r.id)}
      <li
        class="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-border py-3"
      >
        <a href="/runs/{r.id}" class="underline underline-offset-2">
          {runTitle(r, processNames.get(r.definition_id))}
        </a>
        <span class="text-sm text-muted">
          {runStatusLabel(r.status)}{r.active_steps.length
            ? ` · ${r.active_steps.map(stepLabel).join(", ")}`
            : ""}
        </span>
      </li>
    {/each}
  </ul>
  {#if list.cursor}
    <button
      type="button"
      onclick={more}
      class="mt-4 min-h-11 text-sm underline underline-offset-2"
    >
      {t("common.loadMore")}
    </button>
  {/if}
{/if}
