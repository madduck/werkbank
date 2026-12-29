import type { RunProgress } from "#lib/api/types";

/** How a step looks on the process overview. The CSS classes are `pw-<mark>` in `app.css`. */
export type StepMark = "done" | "todo" | "current";

/**
 * The mark of every step of a run, keyed by BPMN element ID. Open steps are current, finished steps
 * are done, and the steps the engine still expects are to do. A later mark replaces an earlier one,
 * so a step that a revert sends back to is to do again (engine ADR-0124).
 */
export function overviewMarks(progress: RunProgress): Record<string, StepMark> {
  const marks: Record<string, StepMark> = {};
  for (const step of progress.items)
    if (step.status === "done") marks[step.step_id] = "done";
  for (const step of progress.upcoming) marks[step.id] = "todo";
  for (const step of progress.items)
    if (step.status === "open") marks[step.step_id] = "current";
  return marks;
}
