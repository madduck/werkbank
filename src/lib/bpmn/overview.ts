import type { RunProgress, RunView } from "#lib/api/types";
import type { MessageKey } from "#lib/i18n/en";

/** How a part of the process looks. The CSS classes are `pw-<mark>` in `app.css`. */
export type Mark = "done" | "current" | "todo";

/** The shapes and connections of a drawn process. */
export interface ProcessGraph {
  nodes: {
    id: string;
    kind: "start" | "step" | "exclusive" | "parallel" | "end" | "timer";
    name?: string;
    /** The step that a timer sits on. */
    host?: string;
  }[];
  flows: { id: string; source: string; target: string }[];
}

/**
 * The mark of each part of the process, by BPMN element ID. The engine reports steps only, so the
 * rest follows from the connections: a connection is behind the run if it leads from a finished step
 * to one that has opened. Everything that the run has not reached is to do. A step that a cancelled
 * run left open has no mark.
 */
export function overviewMarks(
  { nodes, flows }: ProcessGraph,
  progress: RunProgress,
  run: Pick<RunView, "completed_at" | "results">,
): Record<string, Mark> {
  // A step that was sent back or handed over has a newer entry, or is coming again (ADR-0124).
  const steps = new Map(
    progress.items
      .filter((s) => ["done", "open", "stopped"].includes(s.status))
      .map((s) => [s.step_id, s.status]),
  );
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const leaving = Map.groupBy(flows, (flow) => flow.source);

  // Connections back to an earlier step (ADR-0127). Taking one undoes the steps after it, so none of
  // them is ever behind the run.
  const back = new Set<string>();
  const seen = new Set<string>();
  const walk = (id: string, path: Set<string>) => {
    seen.add(id);
    for (const flow of leaving.get(id) ?? [])
      if (path.has(flow.target)) back.add(flow.id);
      else if (!seen.has(flow.target))
        walk(flow.target, new Set([...path, flow.target]));
  };
  for (const node of nodes)
    if (node.kind === "start") walk(node.id, new Set([node.id]));
  const onward = (id: string) =>
    (leaving.get(id) ?? []).filter((flow) => !back.has(flow.id));

  /** Whether the run got to this node, or through it to a later step. */
  const leads = (id: string): boolean => {
    const node = byId.get(id);
    if (node?.kind === "step") return steps.has(id);
    if (node?.kind === "end")
      return (
        run.completed_at !== null &&
        // Older runs do not say which end points they reached.
        (!node.name ||
          run.results.length === 0 ||
          run.results.includes(node.name))
      );
    return onward(id).some((flow) => leads(flow.target));
  };

  const reached = new Set(steps.keys());
  const follow = (id: string) => {
    let taken = onward(id).filter((flow) => leads(flow.target));
    // Only one path was chosen here. The one straight to a step that opened is the surest.
    if (byId.get(id)?.kind === "exclusive") {
      const direct = taken.filter((flow) => steps.has(flow.target));
      if (direct.length) taken = direct;
    }
    for (const flow of taken) {
      reached.add(flow.id);
      if (reached.has(flow.target)) continue;
      reached.add(flow.target);
      follow(flow.target);
    }
  };
  for (const node of nodes) {
    if (node.kind === "start") reached.add(node.id);
    if (node.kind === "timer" && steps.has(node.host ?? ""))
      reached.add(node.id);
    if (
      node.kind === "start" ||
      steps.get(node.kind === "timer" ? (node.host ?? "") : node.id) === "done"
    )
      follow(node.id);
  }

  const marks: Record<string, Mark> = {};
  for (const { id } of [...nodes, ...flows])
    if (!reached.has(id)) marks[id] = "todo";
  for (const [id, status] of steps)
    if (status !== "stopped")
      marks[id] = status === "open" ? "current" : "done";
  return marks;
}

/** The same in words, for people who cannot see the diagram. */
export function overviewSteps(
  progress: RunProgress,
): { id: string; name: string; state: MessageKey }[] {
  const states: Partial<Record<string, MessageKey>> = {
    done: "run.step.done",
    open: "run.overview.current",
    stopped: "run.step.stopped",
  };
  return [
    ...progress.items.flatMap((step) => {
      const state = states[step.status];
      return state
        ? [{ id: step.id, name: step.step_name ?? step.step_id, state }]
        : [];
    }),
    ...progress.upcoming.map((step) => ({
      id: step.id,
      name: step.name ?? step.id,
      state: (step.certain
        ? "run.step.upcoming"
        : "run.step.possible") as MessageKey,
    })),
  ];
}
