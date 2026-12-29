import { describe, expect, it } from "vitest";
import type { ActivationView, RunProgress } from "#lib/api/types";
import { overviewMarks } from "./overview";

const step = (step_id: string, status: ActivationView["status"]) =>
  ({ step_id, status }) as ActivationView;

describe("overviewMarks", () => {
  it("marks open steps current, finished steps done and upcoming steps to do", () => {
    const progress = {
      items: [
        step("ask", "done"),
        step("review", "open"),
        step("pay", "stopped"),
      ],
      upcoming: [{ id: "close", name: null, certain: true }],
      reverts: [],
      head_seq: 3,
    } as RunProgress;

    expect(overviewMarks(progress)).toEqual({
      ask: "done",
      review: "current",
      close: "todo",
    });
  });

  it("lets a step that a revert sends back to be to do, not done", () => {
    const progress = {
      items: [step("ask", "done"), step("ask", "reverted")],
      upcoming: [{ id: "ask", name: null, certain: true }],
      reverts: [],
      head_seq: 5,
    } as RunProgress;

    expect(overviewMarks(progress)).toEqual({ ask: "todo" });
  });

  it("marks nothing for a finished run", () => {
    const progress = {
      items: [step("ask", "done")],
      upcoming: [],
      reverts: [],
      head_seq: 2,
    } as RunProgress;

    expect(overviewMarks(progress)).toEqual({ ask: "done" });
  });
});
