import { describe, expect, it } from "vitest";
import { taskInputs } from "./task-inputs";

describe("taskInputs", () => {
  it("gives the value of each input the task may read, in the order the engine sent them", () => {
    const inputs = taskInputs(
      [
        { step: "draft", field: "summary" },
        { step: "draft", field: "amount" },
      ],
      {
        steps: { draft: { summary: "Q4 summary", amount: 12 } },
        names: { draft: "Draft" },
        head_seq: 3,
      },
    );
    expect(inputs).toEqual([
      { step: "draft", name: "Draft", field: "summary", value: "Q4 summary" },
      { step: "draft", name: "Draft", field: "amount", value: "12" },
    ]);
  });

  it("leaves out an input whose step has no record, or whose field was not sent", () => {
    const inputs = taskInputs(
      [
        { step: "draft", field: "summary" },
        { step: "review", field: "note" },
        { step: "draft", field: "missing" },
      ],
      {
        steps: { draft: { summary: "Q4 summary" }, review: null },
        names: { draft: null, review: "Review" },
        head_seq: 3,
      },
    );
    expect(inputs).toEqual([
      { step: "draft", name: "draft", field: "summary", value: "Q4 summary" },
    ]);
  });

  it("gives nothing for a task with no inputs", () => {
    expect(taskInputs([], { steps: {}, names: {}, head_seq: 3 })).toEqual([]);
  });
});
