<script lang="ts">
  import type {
    ActivationView,
    RevertView,
    RunProgress,
    Shortfall,
    RunTaskView,
    TaskView,
  } from "#lib/api/types";
  import type { MessageKey } from "#lib/i18n/en";
  import { t } from "#lib/i18n/i18n.svelte";
  import { AFTERWARDS, dueText, isOverdue } from "#lib/deadline";
  import { formatTime } from "#lib/time";
  import { tallyText } from "#lib/tally";
  import type { DeliverableRow } from "#lib/deliverables";
  import FieldValue from "#lib/FieldValue.svelte";
  import TaskForm from "#lib/TaskForm.svelte";
  import ProxyForm from "#lib/admin/ProxyForm.svelte";
  import { placeRows, timeline } from "#lib/timeline";

  /**
   * The run from its start to the steps still to come. `tasks` are the reader's own waiting tasks,
   * each shown as a form in its step. `proxies` are the tasks of other people that an administrator
   * can record for them. `rows` are the data that the reader may see.
   */
  let {
    startedAt,
    progress,
    tasks,
    proxies,
    rows,
    onSubmitted,
    onStale,
    onSendBack,
    onUndo,
    onClose,
  }: {
    startedAt: string;
    progress: RunProgress;
    tasks: TaskView[];
    proxies: RunTaskView[];
    rows: DeliverableRow[];
    onSubmitted: (task: TaskView) => Promise<void>;
    onStale: () => Promise<void>;
    onSendBack: (step: ActivationView) => void;
    onUndo: (revert: RevertView) => void;
    onClose: (vote: ActivationView) => void;
  } = $props();

  const data = $derived(placeRows(progress.items, rows));

  /** The word for each status. Before a time, it says what happened then. */
  const STATUS: Record<ActivationView["status"], MessageKey> = {
    open: "run.step.open",
    done: "run.step.done",
    stopped: "run.step.stopped",
    reverted: "run.step.reverted",
    handed_over: "run.step.handedOver",
  };
  const SENT_BACK: Record<Shortfall, MessageKey> = {
    veto: "run.back.blocked",
    expired: "run.back.fellShort",
    deadline: "run.back.outOfTime",
  };

  const names = (people: ActivationView["done_by"]) =>
    people
      .map((p) =>
        t(
          p.choice === "veto"
            ? "run.step.vetoed"
            : p.choice === "note"
              ? "run.step.abstained"
              : p.proxy
                ? "run.step.proxy"
                : "run.step.person",
          { name: p.display_name },
        ),
      )
      .join(", ");
</script>

{#snippet values(row: DeliverableRow | undefined)}
  {#if row && !row.present}
    <p class="text-sm text-muted">{t("run.noRecord")}</p>
  {:else if row?.fields.length}
    <dl
      class="mt-2 grid grid-cols-[fit-content(50%)_1fr] gap-x-4 gap-y-1 text-sm"
    >
      {#each row.fields as { label, value, link }, i (i)}
        <dt class="break-words text-muted">{label}</dt>
        <dd class="whitespace-pre-wrap break-words">
          <FieldValue {value} {link} />
        </dd>
      {/each}
    </dl>
  {/if}
{/snippet}

<ol class="space-y-6">
  <li class="border-s-2 border-done ps-4">
    <div class="flex flex-wrap items-baseline justify-between gap-x-4">
      <h3 class="font-medium">{t("run.started")}</h3>
      <time datetime={startedAt} class="text-sm text-muted">
        {formatTime(startedAt) ?? startedAt}
      </time>
    </div>
    {#each data.start as row (row.step)}
      {@render values(row)}
    {/each}
  </li>
  {#each timeline(progress) as part, i (i)}{#each part as entry (entry.kind === "step" ? entry.step.id : entry.revert.at)}
      {#if entry.kind === "revert"}
        {const revert = $derived(entry.revert)}
        <li class="border-s-2 border-border ps-4 text-sm">
          <p class={{ "text-muted": revert.undone_by }}>
            {revert.by
              ? t("run.back.line", {
                  name: revert.by.display_name,
                  step: revert.step_name ?? revert.step_id,
                })
              : t(SENT_BACK[revert.blocked_outcome ?? "veto"], {
                  blocked:
                    revert.blocked_step_name ?? revert.blocked_step_id ?? "",
                  step: revert.step_name ?? revert.step_id,
                })}
            <time datetime={revert.at} class="text-muted">
              {formatTime(revert.at) ?? revert.at}
            </time>
          </p>
          {#if revert.reason}
            <p class="mt-1 whitespace-pre-wrap break-words">
              {t("run.back.reason", { reason: revert.reason })}
            </p>
          {/if}
          {#if revert.undone_by}
            <p class="mt-1 text-muted">
              {t("run.back.undoneBy", { name: revert.undone_by.display_name })}
            </p>
          {/if}
          {#if revert.can_undo}
            <button
              type="button"
              onclick={() => onUndo(revert)}
              class="mt-2 min-h-11 rounded-md border border-control px-4"
            >
              {t("run.back.undo")}
            </button>
          {/if}
        </li>
      {:else}
        {const step = $derived(entry.step)}
        {const mine = $derived(
          tasks.find((task) => task.activation_id === step.id),
        )}
        {const at = $derived(
          step.status === "open" || step.status === "done"
            ? (step.closed_at ?? step.activated_at)
            : null,
        )}
        <li
          class={[
            "border-s-2 ps-4",
            step.status === "done"
              ? "border-done"
              : step.status === "open"
                ? "border-accent"
                : "border-border",
            {
              "text-muted":
                step.status === "reverted" || step.status === "handed_over",
            },
          ]}
        >
          <div class="flex flex-wrap items-baseline justify-between gap-x-4">
            <!-- Links lead here, and the focus comes here after a step is done. -->
            <h3 id={step.id} tabindex="-1" class="scroll-mt-4 font-medium">
              {step.step_name ?? step.step_id}
            </h3>
            <span class="text-sm text-muted">
              {t(step.out_of_time ? "run.step.outOfTime" : STATUS[step.status])}
              {#if at}
                <time datetime={at}>{formatTime(at) ?? at}</time>
              {/if}
            </span>
          </div>
          {#if step.status === "open" && step.deadline_at}
            <p
              class={[
                "text-sm first-letter:uppercase",
                isOverdue(step.deadline_at) ? "text-danger" : "text-muted",
              ]}
            >
              {dueText(step.deadline_at)}
              {#if step.next_escalation}
                · {t(AFTERWARDS[step.next_escalation])}
              {/if}
            </p>
          {/if}
          {#if step.done_by.length}
            <p class="text-sm text-muted">
              {t("run.step.doneBy", { names: names(step.done_by) })}
            </p>
          {/if}
          {#each step.done_by.filter((p) => p.reason) as p (p.id)}
            <p class="text-sm break-words whitespace-pre-wrap">
              {t("run.step.why", {
                name: p.display_name,
                reason: p.reason ?? "",
              })}
            </p>
          {/each}
          {#if step.waiting_on.length}
            <p class="text-sm text-muted">
              {t("run.waitingOn", {
                names: step.waiting_on.map((p) => p.display_name).join(", "),
              })}
            </p>
          {/if}
          {#if step.tally}
            <p class="text-sm text-muted">{tallyText(step.tally)}</p>
          {/if}
          {@render values(data.opened.get(step.id))}
          {#if mine}
            <TaskForm task={mine} {onSubmitted} {onStale} />
          {/if}
          {#each proxies.filter((task) => task.activation_id === step.id) as task (task.id)}
            <ProxyForm {task} {onSubmitted} {onStale} />
          {/each}
          {#if step.can_close}
            <button
              type="button"
              onclick={() => onClose(step)}
              class="mt-2 min-h-11 rounded-md border border-control px-4"
            >
              {t("run.close.button")}
            </button>
          {/if}
          {#if step.undoes}
            <button
              type="button"
              onclick={() => onSendBack(step)}
              aria-label={t("run.back.toNamed", {
                step: step.step_name ?? step.step_id,
              })}
              class="mt-1 min-h-11 text-sm underline underline-offset-2"
            >
              {t("run.back.to")}
            </button>
          {/if}
        </li>
      {/if}
    {/each}{/each}
  {#each progress.upcoming as step (step.id)}
    <li
      class="flex flex-wrap items-baseline justify-between gap-x-4 border-s-2 border-border ps-4 text-muted"
    >
      <span>{step.name ?? step.id}</span>
      <span class="text-sm">
        {t(step.certain ? "run.step.upcoming" : "run.step.possible")}
      </span>
    </li>
  {/each}
</ol>
