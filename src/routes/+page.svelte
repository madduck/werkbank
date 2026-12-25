<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { replaceState } from "$app/navigation";
  import { AuthRequiredError, ApiError } from "#lib/api/client";
  import { SvelteMap } from "svelte/reactivity";
  import {
    getDefinition,
    getRun,
    listRuns,
    listStartable,
    listTasks,
  } from "#lib/api/endpoints";
  import { redirectToLogin } from "#lib/api/auth";
  import type { DefinitionView, RunView, TaskView } from "#lib/api/types";
  import { formatDeadline } from "#lib/deadline";
  import { t } from "#lib/i18n/i18n.svelte";
  import { coalesce } from "#lib/live/updates";
  import { subscribe } from "#lib/live/socket";
  import { runStatusLabel, runTitle } from "#lib/run-names";
  import { showToast } from "#lib/toast.svelte";

  /** Process name by definition id. A definition never changes, so each one is read once. */
  const processNames = new SvelteMap<string, string>();
  /** Runs by id. A run keeps its definition and start time, so each run is read once. */
  const knownRuns = new SvelteMap<string, RunView>();
  let tasks = $state<TaskView[]>([]);
  let tasksCursor = $state<string | null>(null);
  let runs = $state<RunView[]>([]);
  let startable = $state<DefinitionView[]>([]);
  let startableCursor = $state<string | null>(null);
  let loading = $state(true);
  const done = $derived(page.url.searchParams.get("done"));
  /** `?runs=completed` lists completed runs. The default tab lists the others. */
  const completedTab = $derived(
    page.url.searchParams.get("runs") === "completed",
  );
  const shownRuns = $derived(
    runs.filter((r) => (r.status === "completed") === completedTab),
  );

  /** Reads what is still missing to name the runs of these tasks and the listed runs. */
  async function nameRuns(items: TaskView[]) {
    for (const r of runs) knownRuns.set(r.id, r);
    const missing = [...new Set(items.map((x) => x.run_id))].filter(
      (id) => !knownRuns.has(id),
    );
    for (const r of await Promise.all(missing.map((id) => getRun(id))))
      knownRuns.set(r.id, r);
    const unnamed = [
      ...new Set([...knownRuns.values()].map((r) => r.definition_id)),
    ].filter((id) => !processNames.has(id));
    for (const d of await Promise.all(unnamed.map((id) => getDefinition(id))))
      processNames.set(d.id, d.name);
  }

  function fail(e: unknown) {
    if (e instanceof AuthRequiredError) return redirectToLogin();
    showToast(
      e instanceof ApiError ? e.message : t("dashboard.loadFailed"),
      "error",
    );
  }

  async function load() {
    loading = true;
    try {
      const [list, r] = await Promise.all([listTasks(), listRuns()]);
      tasks = list.items;
      tasksCursor = list.next_cursor;
      runs = r.items;
      await nameRuns(list.items);
    } catch (e) {
      fail(e);
    } finally {
      loading = false;
    }
  }

  /** Any notice may change the task list or the run list, so both are read again. */
  const reload = coalesce(load);

  async function more() {
    if (!tasksCursor) return;
    try {
      const list = await listTasks(tasksCursor);
      tasks = [...tasks, ...list.items];
      tasksCursor = list.next_cursor;
      await nameRuns(list.items);
    } catch (e) {
      fail(e);
    }
  }

  /** Adds the next page of processes. Run changes do not affect this list, so notices do not reload it. */
  async function moreStartable() {
    try {
      const d = await listStartable(startableCursor);
      startable = [...startable, ...d.items];
      startableCursor = d.next_cursor;
    } catch (e) {
      fail(e);
    }
  }

  onMount(() => {
    // A finished action redirects here with ?done=<text>. Show it once, then drop the parameter so
    // a reload does not show it again. This runs once on mount: as an effect, the toast it adds
    // would re-run it before the URL changed, and it would loop.
    if (done) {
      showToast(done);
      const url = new URL(page.url.href);
      url.searchParams.delete("done");
      replaceState(url, page.state);
    }
    reload();
    moreStartable();
    return subscribe({ onConnect: reload, onNotice: reload });
  });
</script>

<h1 class="mb-6 text-xl font-semibold">{t("dashboard.title")}</h1>

<section class="mb-8" aria-labelledby="waiting-heading">
  <div class="mb-2 flex items-baseline justify-between">
    <h2 id="waiting-heading" class="text-lg font-medium">
      {t("dashboard.waiting")}
    </h2>
    <button
      type="button"
      onclick={reload}
      class="text-sm underline underline-offset-2"
      disabled={loading}
    >
      {t("dashboard.refresh")}
    </button>
  </div>

  {#if loading && tasks.length === 0}
    <p class="text-muted">{t("common.loading")}</p>
  {:else if tasks.length === 0}
    <p class="text-muted">{t("dashboard.nothingWaiting")}</p>
  {:else}
    <ul>
      {#each tasks as task (task.id)}
        {let due = $derived(formatDeadline(task.deadline_at))}
        {let run = $derived(knownRuns.get(task.run_id))}
        <li
          class="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-border py-3"
        >
          <a
            href="/tasks/{task.id}"
            class="font-medium underline underline-offset-2"
          >
            {task.step_name ?? t("task.fallbackName")}
          </a>
          <span class="text-sm text-muted">
            {run
              ? `${runTitle(run, processNames.get(run.definition_id))} · `
              : ""}{task.action_label ?? ""}{due
              ? ` · ${t("common.due", { date: due })}`
              : ""}
          </span>
        </li>
      {/each}
    </ul>
    {#if tasksCursor}
      <button
        type="button"
        onclick={more}
        class="mt-4 text-sm underline underline-offset-2"
      >
        {t("common.loadMore")}
      </button>
    {/if}
  {/if}
</section>

{#if startable.length > 0}
  <section class="mb-8" aria-labelledby="start-heading">
    <h2 id="start-heading" class="mb-2 text-lg font-medium">
      {t("dashboard.start")}
    </h2>
    <ul>
      {#each startable as d (d.id)}
        <li class="border-b border-border">
          <a
            href="/start/{d.id}"
            class="inline-flex min-h-11 items-center font-medium underline underline-offset-2"
          >
            {d.name}
          </a>
        </li>
      {/each}
    </ul>
    {#if startableCursor}
      <button
        type="button"
        onclick={moreStartable}
        class="mt-4 text-sm underline underline-offset-2"
      >
        {t("common.loadMore")}
      </button>
    {/if}
  </section>
{/if}

<section aria-labelledby="runs-heading">
  <h2 id="runs-heading" class="mb-2 text-lg font-medium">
    {t("dashboard.runs")}
  </h2>
  <nav
    aria-label={t("runs.lists")}
    class="mb-4 flex gap-x-6 border-b border-border text-sm"
  >
    <a
      href="/"
      aria-current={completedTab ? undefined : "page"}
      class="-mb-px inline-flex min-h-11 items-center border-b-2 px-1 {completedTab
        ? 'border-transparent text-muted'
        : 'border-accent font-medium'}"
    >
      {t("runs.current")}
    </a>
    <a
      href="/?runs=completed"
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
</section>
