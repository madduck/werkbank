<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { ApiError, AuthRequiredError } from "#lib/api/client";
  import { redirectToLogin } from "#lib/api/auth";
  import { listRuns } from "#lib/api/endpoints";
  import type { RunView } from "#lib/api/types";
  import { subscribe } from "#lib/live/socket";
  import { coalesce } from "#lib/live/updates";
  import { showToast } from "#lib/toast.svelte";
  import { formatTime } from "#lib/time";
  import { t } from "#lib/i18n/i18n.svelte";
  import { runStatusLabel } from "#lib/run-names";

  let runs = $state<RunView[]>([]);
  /** `?archived=true` lists archived runs only. The default list leaves them out (ADR-0087). */
  const archived = $derived(page.url.searchParams.get("archived") === "true");

  async function load() {
    try {
      // The first page of runs you can see, newest activity first. The current list keeps running
      // and cancelled runs, and hides completed ones as this page always has.
      const items = (await listRuns(archived)).items;
      runs = archived ? items : items.filter((r) => r.status !== "completed");
    } catch (e) {
      if (e instanceof AuthRequiredError) return redirectToLogin();
      showToast(
        e instanceof ApiError ? e.message : t("runs.loadFailed"),
        "error",
      );
    }
  }

  const reload = coalesce(load);

  // Changing list starts empty, so rows from the other list do not show under this tab.
  $effect(() => {
    void archived;
    runs = [];
    reload();
  });

  onMount(() => subscribe({ onConnect: reload, onNotice: reload }));
</script>

<nav
  aria-label={t("runs.lists")}
  class="mb-4 flex gap-x-6 border-b border-border text-sm"
>
  <a
    href="/admin/runs"
    aria-current={archived ? undefined : "page"}
    class="-mb-px inline-flex min-h-11 items-center border-b-2 px-1 {archived
      ? 'border-transparent text-muted'
      : 'border-accent font-medium'}"
  >
    {t("runs.current")}
  </a>
  <a
    href="/admin/runs?archived=true"
    aria-current={archived ? "page" : undefined}
    class="-mb-px inline-flex min-h-11 items-center border-b-2 px-1 {archived
      ? 'border-accent font-medium'
      : 'border-transparent text-muted'}"
  >
    {t("runs.archived")}
  </a>
</nav>

{#if runs.length === 0}
  <p class="text-muted">
    {archived ? t("runs.noArchived") : t("runs.noCurrent")}
  </p>
{:else}
  <ul class="space-y-3">
    {#each runs as r (r.id)}
      <li class="border-b border-border pb-3 text-sm">
        <div class="flex justify-between gap-3">
          <a
            href={`/admin/runs/${r.id}`}
            class="font-mono underline underline-offset-2"
          >
            {r.id.slice(0, 8)}
          </a>
          <span class="text-muted">
            {t("runs.startedAt", {
              status: runStatusLabel(r.status),
              time: formatTime(r.started_at) ?? r.started_at,
            })}
          </span>
        </div>
        <ul class="mt-1 space-y-0.5">
          {#each r.active_steps as s (s.id)}
            <li>
              {s.name ?? s.id}
              <span class="text-muted">
                · {t("runs.waitingOn", {
                  names:
                    s.waiting_on.map((p) => p.display_name).join(", ") ||
                    t("runs.nobody"),
                })}
              </span>
            </li>
          {:else}
            <li class="text-muted">{t("runs.noOpenSteps")}</li>
          {/each}
        </ul>
      </li>
    {/each}
  </ul>
{/if}
