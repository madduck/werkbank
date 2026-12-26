import type { RunView } from "./api/types";
import type { MessageKey } from "./i18n/en";
import { t } from "./i18n/i18n.svelte";
import { formatTime } from "./time";

/**
 * The text that names a run. A run the starter named shows that name. Otherwise it shows its process
 * and when it started, because several runs of one process can be open at once. Without the process
 * name, the start of the run id stands in for it.
 */
export function runTitle(
  run: RunView,
  processName: string | undefined,
): string {
  if (run.name) return run.name;
  return t("runs.namedStart", {
    process: processName ?? run.id.slice(0, 8),
    time: formatTime(run.started_at) ?? run.started_at,
  });
}

const STATUS_KEY: Record<string, MessageKey> = {
  running: "runs.status.running",
  completed: "runs.status.completed",
  cancelled: "runs.status.cancelled",
  archived: "runs.status.archived",
};

/** The word for a run status. A status the engine adds later is shown as it comes. */
export function runStatusLabel(status: string): string {
  const key = STATUS_KEY[status];
  return key ? t(key) : status;
}

/** How a run stands, with the end that a completed one reached, such as “Completed: Rejected”. */
export function runStateLabel(run: Pick<RunView, "status" | "results">) {
  const status = runStatusLabel(run.status);
  return run.results.length
    ? t("runs.endedAs", { status, result: run.results.join(", ") })
    : status;
}
