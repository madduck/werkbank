<script lang="ts">
  import type { ActivationView, RunProgress, TaskView } from "#lib/api/types";
  import type { MessageKey } from "#lib/i18n/en";
  import { t } from "#lib/i18n/i18n.svelte";
  import { formatTime } from "#lib/time";

  /** `tasks` are the reader's own waiting tasks. A step that waits for one links to it. */
  let { progress, tasks }: { progress: RunProgress; tasks: TaskView[] } =
    $props();

  /** The word for each status. Before a time, it says what happened then. */
  const STATUS: Record<ActivationView["status"], MessageKey> = {
    open: "run.step.open",
    done: "run.step.done",
    stopped: "run.step.stopped",
  };

  const names = (people: ActivationView["done_by"]) =>
    people
      .map((p) =>
        p.proxy
          ? t("run.step.proxy", { name: p.display_name })
          : p.display_name,
      )
      .join(", ");
</script>

<ol class="space-y-3">
  {#each progress.items as step (step.id)}
    {const mine = $derived(
      tasks.find((task) => task.activation_id === step.id),
    )}
    {const at = $derived(
      step.status === "stopped" ? null : (step.closed_at ?? step.activated_at),
    )}
    <li class="border-b border-border pb-3">
      <div class="flex flex-wrap items-baseline justify-between gap-x-4">
        {#if mine}
          <a
            href={`/tasks/${mine.id}`}
            class="inline-flex min-h-11 items-center font-medium underline"
          >
            {step.step_name ?? step.step_id}
          </a>
        {:else}
          <span class="font-medium">{step.step_name ?? step.step_id}</span>
        {/if}
        <span class="text-sm text-muted">
          {t(STATUS[step.status])}
          {#if at}
            <time datetime={at}>{formatTime(at) ?? at}</time>
          {/if}
        </span>
      </div>
      {#if step.done_by.length}
        <p class="text-sm text-muted">
          {t("run.step.doneBy", { names: names(step.done_by) })}
        </p>
      {/if}
      {#if step.waiting_on.length}
        <p class="text-sm text-muted">
          {t("run.waitingOn", {
            names: step.waiting_on.map((p) => p.display_name).join(", "),
          })}
        </p>
      {/if}
    </li>
  {/each}
  {#each progress.upcoming as step (step.id)}
    <li
      class="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-border pb-3 text-muted"
    >
      <span>{step.name ?? step.id}</span>
      <span class="text-sm">{t("run.step.upcoming")}</span>
    </li>
  {/each}
</ol>
