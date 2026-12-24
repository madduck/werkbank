import { describe, expect, it } from "vitest";
import { formFields } from "./extensions";

describe("formFields", () => {
  it("lists the fields and tells which ones name people", () => {
    const form = {
      type: "object",
      properties: {
        note: { type: "string" },
        team: { type: "array", "x-pw-people": "finance" },
        lead: { type: "string", "x-pw-person": "team" },
      },
    };
    expect(formFields(JSON.stringify(form))).toEqual([
      { name: "note", people: false },
      { name: "team", people: true },
      { name: "lead", people: true },
    ]);
  });

  it.each(["", "{", "null", "[]", '{"properties":null}'])(
    "finds no fields in %j",
    (schema) => expect(formFields(schema)).toEqual([]),
  );
});
