import { expect, it } from "vitest";
import { parseForm } from "#lib/forms/schema";
import {
  canDesign,
  dateProperty,
  editFields,
  kinds,
  newProperty,
  readDateParts,
  writeDateParts,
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

it("keeps each suggested part in its own keyword, and a fixed pair in default", () => {
  const rule = { next_weekday: "monday" };
  const cases = [
    ["date", { day: "2028-02-29" }, { default: "2028-02-29" }],
    ["date", { day: rule }, { "x-pw-default-date": rule }],
    ["time", { time: "09:30" }, { default: "09:30" }],
    [
      "both",
      { day: "2028-02-29", time: "09:30" },
      { default: "2028-02-29T09:30" },
    ],
    ["both", { day: "2028-02-29" }, { "x-pw-default-date": "2028-02-29" }],
    ["both", { time: "09:30" }, { "x-pw-default-time": "09:30" }],
    [
      "both",
      { day: rule, time: "09:30" },
      { "x-pw-default-date": rule, "x-pw-default-time": "09:30" },
    ],
  ] as const;
  for (const [ask, parts, keywords] of cases) {
    const written = writeDateParts(ask, parts);
    expect(JSON.parse(JSON.stringify(written))).toEqual(keywords);
    expect(readDateParts(ask, { ...dateProperty(ask), ...written })).toEqual(
      parts,
    );
  }
  // What is no longer asked for is dropped.
  expect(
    JSON.parse(
      JSON.stringify(writeDateParts("time", { day: rule, time: "09:30" })),
    ),
  ).toEqual({ default: "09:30" });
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
