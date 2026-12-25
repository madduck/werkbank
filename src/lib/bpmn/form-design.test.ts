import { expect, it } from "vitest";
import { parseForm } from "#lib/forms/schema";
import {
  canDesign,
  editFields,
  kinds,
  newProperty,
  type Design,
  type Kind,
} from "./form-design";

it("creates renderable, bounded fields for every type", () => {
  const properties = Object.fromEntries(
    (Object.keys(kinds) as Kind[]).map((kind) => [
      kind,
      newProperty(kind, "team", "people"),
    ]),
  );
  const schema = { type: "object" as const, properties };
  const result = parseForm(schema);
  if (!result.ok) throw new Error(result.reason);
  expect(canDesign(schema, result.fields)).toBe(true);
  expect(result.fields.map((f) => (f.integer ? "integer" : f.kind))).toEqual(
    Object.keys(kinds),
  );
  for (const prop of Object.values(properties)) {
    if (prop.type === "string") expect(prop.maxLength).toBeGreaterThan(0);
  }
  expect(properties.people).toMatchObject({
    maxItems: 1,
    items: { maxLength: 36 },
  });
});

it("renames a pool without losing sibling links or unrelated constraints", () => {
  const schema: Design = {
    type: "object",
    properties: {
      team: newProperty("people", "finance", ""),
      lead: newProperty("person", "", "team"),
      cost: { type: "number", multipleOf: 0.01, "x-note": true },
    },
    required: ["team"],
  };
  expect(editFields(schema, 0, "rename", "lead")).toBe(schema);
  const next = editFields(schema, 0, "rename", "reviewers");
  expect(next.required).toEqual(["reviewers"]);
  expect(next.properties.lead["x-pw-person"]).toBe("reviewers");
  expect(next.properties.cost).toEqual(schema.properties.cost);
  expect(schema.properties.lead["x-pw-person"]).toBe("team");
  const copy = editFields(next, 0, "duplicate");
  expect(copy.required).toEqual(["reviewers", "reviewers_copy"]);
  expect(editFields(copy, 1, "remove")).toEqual(next);
});

it("leaves conditional schemata in source mode", () => {
  const schema = {
    type: "object" as const,
    properties: {},
    if: { required: ["team"] },
  };
  expect(canDesign(schema, [])).toBe(false);
});
