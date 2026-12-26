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
      links: { joe_task: [], draft: ["amount"] },
      head_seq: 3,
    });
    expect(rows).toEqual([
      {
        step: "joe_task",
        name: "Joe’s task",
        present: true,
        fields: [
          { label: "Your result", value: "Joe’s contribution", link: false },
        ],
      },
      { step: "alice_task", name: "alice_task", present: false, fields: [] },
      {
        step: "draft",
        name: "Draft",
        present: true,
        fields: [
          { label: "amount", value: "12", link: false },
          { label: "approved", value: "false", link: false },
        ],
      },
    ]);
  });

  it("links only what the engine names as a link, and only https", () => {
    const url = "https://example.org/doc";
    const [row] = toRows({
      steps: { draft: { doc: url, note: url, old: "javascript:alert(1)" } },
      names: { draft: "Draft" },
      labels: {},
      links: { draft: ["doc", "old"] },
      head_seq: 3,
    });
    expect(row.fields.map((f) => [f.label, f.link])).toEqual([
      ["doc", true],
      ["note", false],
      ["old", false],
    ]);
  });

  it("leaves out a field that the actor cleared", () => {
    const [row] = toRows({
      steps: { draft: { note: null, approved: false } },
      names: { draft: "Draft" },
      labels: {},
      links: {},
      head_seq: 3,
    });
    expect(row.fields.map((f) => f.label)).toEqual(["approved"]);
  });

  it("returns no rows when the user may see no steps", () => {
    expect(
      toRows({ steps: {}, names: {}, labels: {}, links: {}, head_seq: 3 }),
    ).toEqual([]);
  });
});
