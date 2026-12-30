import { describe, expect, it } from "vitest";
import type { ActivationView, RunProgress } from "#lib/api/types";
import {
  overviewMarks,
  overviewSteps,
  type Mark,
  type ProcessGraph,
} from "./overview";

/** Items are `step:status`, in the order in which they opened. */
const progress = (items: string[], upcoming: string[] = []) =>
  ({
    items: items.map((item, i) => {
      const [step_id, status] = item.split(":");
      return { id: `a${i}`, step_id, step_name: null, status };
    }) as ActivationView[],
    upcoming: upcoming.map((id) => ({ id, name: null, certain: true })),
    reverts: [],
    head_seq: 1,
  }) as RunProgress;

const running = { completed_at: null, results: [] };
const completed = (...results: string[]) => ({
  completed_at: "2026-12-01T09:00:00Z",
  results,
});

/** Connections are `source>target`, which is also their ID. The kind of a node follows its name. */
function graph(...flows: string[]): ProcessGraph {
  const ids = new Set(flows.flatMap((flow) => flow.split(">")));
  const kind = (id: string) =>
    (/^(start|exclusive|parallel|end)/.exec(id)?.[1] ??
      "step") as ProcessGraph["nodes"][number]["kind"];
  return {
    nodes: [...ids].map((id) => ({ id, kind: kind(id), name: id })),
    flows: flows.map((id) => {
      const [source, target] = id.split(">");
      return { id, source, target };
    }),
  };
}

const having = (marks: Record<string, Mark>, mark: Mark) =>
  Object.keys(marks)
    .filter((id) => marks[id] === mark)
    .sort();

describe("overviewMarks", () => {
  it("fades everything after the current step, and nothing before it", () => {
    const line = graph("start>ask", "ask>review", "review>pay", "pay>end");
    const marks = overviewMarks(
      line,
      progress(["ask:done", "review:open"], ["pay"]),
      running,
    );
    expect(having(marks, "done")).toEqual(["ask"]);
    expect(having(marks, "current")).toEqual(["review"]);
    expect(having(marks, "todo")).toEqual([
      "end",
      "pay",
      "pay>end",
      "review>pay",
    ]);
  });

  it("fades a join that still waits for a parallel step", () => {
    const fork = graph(
      "start>parallel1",
      "parallel1>joe",
      "parallel1>alice",
      "joe>parallel2",
      "alice>parallel2",
      "parallel2>close",
      "close>end",
    );
    const waiting = overviewMarks(
      fork,
      progress(["joe:done", "alice:open"], ["close"]),
      running,
    );
    expect(having(waiting, "todo")).toEqual([
      "alice>parallel2",
      "close",
      "close>end",
      "end",
      "joe>parallel2",
      "parallel2",
      "parallel2>close",
    ]);
    const joined = overviewMarks(
      fork,
      progress(["joe:done", "alice:done", "close:open"]),
      running,
    );
    expect(having(joined, "todo")).toEqual(["close>end", "end"]);
  });

  const votes = graph(
    "start>draft",
    "draft>vote",
    "vote>exclusive1",
    "exclusive1>draft",
    "exclusive1>fix",
    "exclusive1>exclusive2",
    "fix>exclusive2",
    "exclusive2>publish",
    "publish>endPublished",
    "exclusive1>endRejected",
  );

  it("fades the paths that a vote did not choose, and the way back", () => {
    const marks = overviewMarks(
      votes,
      progress(["draft:done", "vote:done", "fix:done", "publish:done"]),
      completed("endPublished"),
    );
    expect(having(marks, "todo")).toEqual([
      "endRejected",
      "exclusive1>draft",
      "exclusive1>endRejected",
      "exclusive1>exclusive2",
    ]);
  });

  it("shows the end point that the run reached", () => {
    const marks = overviewMarks(
      votes,
      progress(["draft:done", "vote:done"]),
      completed("endRejected"),
    );
    expect(marks).not.toHaveProperty("endRejected");
    expect(marks).not.toHaveProperty(["exclusive1>endRejected"]);
    expect(marks.endPublished).toBe("todo");
  });

  it("fades the steps that sending the run back undid", () => {
    const marks = overviewMarks(
      votes,
      progress(["draft:reverted", "vote:reverted", "draft:open"], ["vote"]),
      running,
    );
    expect(having(marks, "current")).toEqual(["draft"]);
    expect(marks.vote).toBe("todo");
    expect(marks["draft>vote"]).toBe("todo");
    expect(marks).not.toHaveProperty(["start>draft"]);
  });

  it("gives the step that a cancelled run left open no mark", () => {
    const line = graph("start>ask", "ask>end");
    const marks = overviewMarks(line, progress(["ask:stopped"]), running);
    expect(marks).toEqual({ "ask>end": "todo", end: "todo" });
  });

  it("shows a timer like the step it sits on", () => {
    const { nodes, flows } = graph("start>ask", "ask>pay", "pay>end");
    const timed: ProcessGraph = {
      nodes: [
        ...nodes,
        { id: "ask_due", kind: "timer", host: "ask" },
        { id: "pay_due", kind: "timer", host: "pay" },
      ],
      flows,
    };
    const marks = overviewMarks(timed, progress(["ask:open"]), running);
    expect(marks).not.toHaveProperty("ask_due");
    expect(marks.pay_due).toBe("todo");
  });
});

describe("overviewSteps", () => {
  it("says in words where each step stands, and leaves out undone work", () => {
    const steps = overviewSteps({
      ...progress(["ask:reverted", "ask:done", "review:open"]),
      upcoming: [
        { id: "pay", name: "Pay", certain: true },
        { id: "fix", name: null, certain: false },
      ],
    });
    expect(steps.map(({ name, state }) => [name, state])).toEqual([
      ["ask", "run.step.done"],
      ["review", "run.overview.current"],
      ["Pay", "run.step.upcoming"],
      ["fix", "run.step.possible"],
    ]);
  });
});
