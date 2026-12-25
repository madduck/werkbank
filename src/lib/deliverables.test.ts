import { describe, expect, it } from "vitest";
import { toRows } from "./deliverables";

describe("toRows", () => {
  it("marks a null step as missing and shows the rest as text", () => {
    const rows = toRows({
      steps: {
        joe_task: { result: "Joe’s contribution" },
        alice_task: null,
        draft: { amount: 12, approved: false },
      },
      names: { joe_task: "Joe’s task", alice_task: null, draft: "Draft" },
      labels: {
        joe_task: { result: "Your result" },
        alice_task: {},
        draft: {},
      },
      head_seq: 3,
    });
    expect(rows).toEqual([
      {
        step: "joe_task",
        name: "Joe’s task",
        present: true,
        fields: [["Your result", "Joe’s contribution"]],
      },
      { step: "alice_task", name: "alice_task", present: false, fields: [] },
      {
        step: "draft",
        name: "Draft",
        present: true,
        fields: [
          ["amount", "12"],
          ["approved", "false"],
        ],
      },
    ]);
  });

  it("returns no rows when the user may see no steps", () => {
    expect(toRows({ steps: {}, names: {}, labels: {}, head_seq: 3 })).toEqual(
      [],
    );
  });
});
