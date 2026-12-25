import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "./i18n/i18n.svelte";
import { taskInputs } from "./task-inputs";

describe("taskInputs", () => {
  afterEach(() => i18n.set(null));

  it("names the step in the chosen language", () => {
    i18n.set("de");
    const [input] = taskInputs([{ step: "draft", field: "summary" }], {
      steps: { draft: { summary: "Q4" } },
      names: { draft: "Entwurf" },
      labels: {},
      links: {},
      head_seq: 3,
    });
    expect(input.heading).toBe("summary aus Entwurf");
  });

  it("gives the value of each input the task may read, in the order the engine sent them", () => {
    const inputs = taskInputs(
      [
        { step: "draft", field: "summary" },
        { step: "draft", field: "amount" },
      ],
      {
        steps: { draft: { summary: "Q4 summary", amount: 12 } },
        names: { draft: "Draft" },
        labels: { draft: { summary: "Your summary" } },
        links: {},
        head_seq: 3,
      },
    );
    expect(inputs).toEqual([
      {
        step: "draft",
        field: "summary",
        heading: "Your summary from Draft",
        value: "Q4 summary",
        link: false,
      },
      {
        step: "draft",
        field: "amount",
        heading: "amount from Draft",
        value: "12",
        link: false,
      },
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
        labels: { draft: {}, review: {} },
        links: {},
        head_seq: 3,
      },
    );
    expect(inputs).toEqual([
      {
        step: "draft",
        field: "summary",
        heading: "summary from draft",
        value: "Q4 summary",
        link: false,
      },
    ]);
  });

  it("shows a title alone if its step has no name", () => {
    const [input] = taskInputs([{ step: "start", field: "note" }], {
      steps: { start: { note: "Draft the agenda" } },
      names: { start: null },
      labels: { start: { note: "What to do" } },
      links: {},
      head_seq: 1,
    });
    expect(input.heading).toBe("What to do");
  });

  it("gives nothing for a task with no inputs", () => {
    expect(
      taskInputs([], {
        steps: {},
        names: {},
        labels: {},
        links: {},
        head_seq: 3,
      }),
    ).toEqual([]);
  });
});
