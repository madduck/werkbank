import type { ActivationView, RevertView, RunProgress } from "./api/types";
import type { DeliverableRow } from "./deliverables";

export type TimelineEntry =
  | { kind: "step"; at: number; step: ActivationView }
  | { kind: "revert"; at: number; revert: RevertView };

/**
 * What happened in a run, oldest first, and then the steps that are open. A step counts from when it
 * closed, so parallel steps are in the order in which people finished them. The open steps are apart:
 * a page that moved one while someone types in its form would take the focus away.
 */
export function timeline({
  items,
  reverts,
}: RunProgress): [past: TimelineEntry[], open: TimelineEntry[]] {
  const entries: TimelineEntry[] = [
    ...items.map((step) => ({
      kind: "step" as const,
      at: closedAt(step),
      step,
    })),
    ...reverts.map((revert) => ({
      kind: "revert" as const,
      at: Date.parse(revert.at),
      revert,
    })),
  ];
  // The sort is stable, so a step that was blocked comes before the revert that this caused.
  // Subtracting would give NaN for two open steps.
  entries.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const isOpen = (entry: TimelineEntry) =>
    entry.kind === "step" && entry.step.status === "open";
  return [entries.filter((entry) => !isOpen(entry)), entries.filter(isOpen)];
}

function closedAt(step: ActivationView): number {
  if (step.closed_at) return Date.parse(step.closed_at);
  // The run was cancelled while the step was open, so nothing came after it.
  return step.status === "stopped" ? Infinity : Date.parse(step.activated_at);
}

/**
 * The data for each opening of a step, by its ID. The engine reports data by step, and leaves out
 * openings that were set aside, so they belong to the latest one that still counts. `start` is
 * what belongs to no step: the start form.
 */
export function placeRows(
  items: ActivationView[],
  rows: DeliverableRow[],
): { start: DeliverableRow[]; opened: Map<string, DeliverableRow> } {
  const start: DeliverableRow[] = [];
  const opened = new Map<string, DeliverableRow>();
  for (const row of rows) {
    const step = items.findLast(
      (item) =>
        item.step_id === row.step &&
        item.status !== "reverted" &&
        item.status !== "handed_over",
    );
    if (step) opened.set(step.id, row);
    else start.push(row);
  }
  return { start, opened };
}
