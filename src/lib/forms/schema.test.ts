import { describe, expect, it } from "vitest";
import {
  buildData,
  describeFieldError,
  earlierValues,
  initialValues,
  parseForm,
  personOptions,
} from "./schema";

it("suggests only valid dates and lets the actor clear them", () => {
  const date = { type: "string", format: "date" };
  const form = parseForm({
    type: "object",
    properties: {
      due: { ...date, default: "2028-02-29" },
      invalid: { ...date, default: "2027-02-29" },
    },
  });
  if (!form.ok) throw new Error(form.reason);
  const values = initialValues(form);
  expect(buildData(form.fields, values)).toEqual({ due: "2028-02-29" });
  values.due = "";
  expect(buildData(form.fields, values)).toEqual({ due: null });
});

it("sends null for a cleared default, so the engine does not fill it in again", () => {
  const form = parseForm({
    type: "object",
    properties: {
      note: { type: "string", maxLength: 10, default: "hello" },
      count: { type: "integer", default: 0 },
      kind: { type: "string", enum: ["a", "b"], default: "b" },
      fixed: {
        type: "string",
        maxLength: 10,
        default: "x",
        "x-pw-read-only": true,
      },
      plain: { type: "string", maxLength: 10 },
      empty: { type: "string", maxLength: 10, default: "" },
    },
  });
  if (!form.ok) throw new Error(form.reason);
  const cleared = {
    note: "",
    count: null,
    kind: "",
    fixed: "",
    plain: "",
    empty: "",
  };
  const data = { note: null, count: null, kind: null, fixed: "x" };
  expect(buildData(form.fields, cleared)).toEqual(data);
  // A reopened step can start without an answer to a field that has a default.
  expect(buildData(form.fields, {})).toEqual(data);
});

it("prefills static defaults, and a read-only field always submits its default", () => {
  const form = parseForm({
    type: "object",
    properties: {
      note: { type: "string", maxLength: 10, default: "hello" },
      count: { type: "integer", default: 3, "x-pw-read-only": true },
      ok: { type: "boolean", default: false, "x-pw-read-only": true },
      kind: { type: "string", enum: ["a", "b"], default: "b" },
      free: { type: "string", maxLength: 10, "x-pw-read-only": true },
    },
  });
  if (!form.ok) throw new Error(form.reason);
  const byName = Object.fromEntries(form.fields.map((f) => [f.name, f]));
  expect(byName.count.readOnly).toBe(true);
  expect(byName.free.readOnly).toBe(false);
  const values = initialValues(form);
  expect(values).toEqual({ note: "hello", count: 3, ok: false, kind: "b" });
  values.count = 9;
  values.ok = true;
  expect(buildData(form.fields, values)).toEqual({
    note: "hello",
    count: 3,
    ok: false,
    kind: "b",
  });
});

it("keeps earlier answers, except for read-only fields", () => {
  const form = parseForm({
    type: "object",
    properties: {
      note: { type: "string", maxLength: 10 },
      count: { type: "integer", default: 3, "x-pw-read-only": true },
    },
  });
  if (!form.ok) throw new Error(form.reason);
  expect(earlierValues(form, { note: "kept", count: 7 }, {})).toEqual({
    note: "kept",
    count: 3,
  });
});

it("refuses a default that does not fit its field, rather than guessing", () => {
  const bad = [
    { type: "string", maxLength: 3, default: "four" },
    { type: "integer", default: 1.5 },
    { type: "number", minimum: 2, default: 1 },
    { type: "number", maximum: 3, default: 5 },
    { type: "string", enum: ["a"], default: "b" },
    { type: "boolean", default: "yes" },
    {
      type: "array",
      "x-pw-people": "f",
      items: { type: "string" },
      default: [],
    },
  ];
  for (const prop of bad)
    expect(parseForm({ type: "object", properties: { f: prop } }).ok).toBe(
      false,
    );
});

it("marks fields for the internals section", () => {
  const form = parseForm({
    type: "object",
    properties: {
      token: { type: "string", maxLength: 9, "x-pw-internal": true },
    },
  });
  if (!form.ok) throw new Error(form.reason);
  expect(form.fields[0].internal).toBe(true);
});

const pooled = {
  type: "object",
  properties: {
    people: {
      type: "array",
      minItems: 1,
      maxItems: 10,
      items: { type: "string", maxLength: 36 },
      "x-pw-people": "finance",
    },
    lead: { type: "string", maxLength: 36, "x-pw-person": "people" },
  },
};

const people = [
  { id: "u-1", display_name: "Ada" },
  { id: "u-2", display_name: "Grace" },
];

const schema = {
  type: "object",
  required: ["summary"],
  properties: {
    summary: { type: "string", maxLength: 4096, title: "Summary" },
    kind: { type: "string", enum: ["a", "b"] },
    due: { type: "string", format: "date" },
    amount: { type: "number", minimum: 0 },
    approved: { type: "boolean" },
  },
};

describe("parseForm", () => {
  it("treats a missing form as having no fields", () => {
    expect(parseForm(null)).toEqual({ ok: true, fields: [] });
  });

  it("maps each supported property to an input kind", () => {
    const parsed = parseForm(schema);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const byName = Object.fromEntries(parsed.fields.map((f) => [f.name, f]));
    expect(byName.summary).toMatchObject({
      kind: "textarea",
      label: "Summary",
      required: true,
    });
    expect(byName.kind).toMatchObject({
      kind: "select",
      options: [
        { value: "a", label: "a" },
        { value: "b", label: "b" },
      ],
    });
    expect(byName.due.kind).toBe("date");
    expect(byName.amount).toMatchObject({
      kind: "number",
      numeric: true,
      minimum: 0,
    });
    expect(byName.approved.kind).toBe("checkbox");
  });

  it("refuses a string with no maxLength", () => {
    expect(
      parseForm({ type: "object", properties: { x: { type: "string" } } }).ok,
    ).toBe(false);
  });

  it.each([
    ["uri", true],
    ["date-time", false],
    ["email", false],
  ])("a string with format %s is supported: %s", (format, ok) => {
    const x = { type: "string", maxLength: 100, format };
    expect(parseForm({ type: "object", properties: { x } }).ok).toBe(ok);
  });

  it("reports unsupported types rather than guessing", () => {
    const parsed = parseForm({
      type: "object",
      properties: { items: { type: "array" } },
    });
    expect(parsed.ok).toBe(false);
  });
});

describe("buildData", () => {
  it("omits blank values and keeps a false checkbox", () => {
    const parsed = parseForm(schema);
    if (!parsed.ok) throw new Error("fixture should parse");
    const data = buildData(parsed.fields, {
      summary: "",
      kind: "",
      amount: "12.5",
      approved: false,
    });
    expect(data).toEqual({ amount: 12.5, approved: false });
  });

  it("keeps an unparseable number as sent, so the engine can reject it", () => {
    const parsed = parseForm(schema);
    if (!parsed.ok) throw new Error("fixture should parse");
    expect(buildData(parsed.fields, { amount: "abc" })).toEqual({
      amount: "abc",
      approved: false,
    });
  });
});

describe("people keywords", () => {
  it("reads a pool as people and a lead as a person of that pool", () => {
    const parsed = parseForm(pooled);
    if (!parsed.ok) throw new Error("fixture should parse");
    const byName = Object.fromEntries(parsed.fields.map((f) => [f.name, f]));
    expect(byName.people).toMatchObject({ kind: "people", required: false });
    expect(byName.lead).toMatchObject({ kind: "person", of: "people" });
  });

  it("refuses a pool whose items are not strings", () => {
    const schema = {
      type: "object",
      properties: {
        people: {
          type: "array",
          items: { type: "integer" },
          "x-pw-people": "f",
        },
      },
    };
    expect(parseForm(schema).ok).toBe(false);
  });

  it("keeps a pool of people and drops an empty pool", () => {
    const parsed = parseForm(pooled);
    if (!parsed.ok) throw new Error("fixture should parse");
    expect(buildData(parsed.fields, { people: ["u-1"], lead: "u-1" })).toEqual({
      people: ["u-1"],
      lead: "u-1",
    });
    expect(buildData(parsed.fields, { people: [], lead: "" })).toEqual({});
  });

  it("drops a lead who is not among the chosen people", () => {
    const parsed = parseForm(pooled);
    if (!parsed.ok) throw new Error("fixture should parse");
    expect(buildData(parsed.fields, { people: ["u-1"], lead: "u-2" })).toEqual({
      people: ["u-1"],
    });
  });
});

describe("personOptions", () => {
  it("maps each person to a value and label", () => {
    expect(personOptions(people)).toEqual([
      { value: "u-1", label: "Ada" },
      { value: "u-2", label: "Grace" },
    ]);
  });

  it("keeps only the chosen people when a list is given", () => {
    expect(personOptions(people, ["u-2"])).toEqual([
      { value: "u-2", label: "Grace" },
    ]);
  });
});

describe("describeFieldError", () => {
  it("says what a link needs", () => {
    expect(describeFieldError("format", "link")).toMatch(/https/);
    expect(describeFieldError("format", "date")).not.toMatch(/https/);
  });

  it("translates known codes and falls back for others", () => {
    expect(describeFieldError("required")).toBe("This field is required.");
    expect(describeFieldError("something_new")).toBe(
      "This value is not valid.",
    );
  });
});

describe("a people field for one person", () => {
  const one = (maxItems: number) =>
    parseForm({
      type: "object",
      properties: {
        who: { ...pooled.properties.people, maxItems },
      },
    });

  it("is marked as a single choice, and only then", () => {
    expect(one(1)).toMatchObject({ ok: true, fields: [{ single: true }] });
    expect(one(2)).toMatchObject({ ok: true, fields: [{ single: false }] });
  });

  it("explains that a chosen person is no longer available", () => {
    expect(describeFieldError("not_member")).toMatch(/no longer available/);
    expect(describeFieldError("read_only")).toMatch(/cannot be changed/);
  });
});

describe("earlierValues", () => {
  it("starts from earlier answers, without people who cannot be chosen now", () => {
    const form = parseForm(pooled);
    const previous = { people: ["u-1", "u-9"], lead: "u-1", unknown: "x" };
    const values = earlierValues(form, previous, { people });
    expect(values).toEqual({ people: ["u-1"], lead: "u-1" });
    if (!form.ok) throw new Error(form.reason);
    // A lead who left the pool is dropped with it.
    const gone = earlierValues(
      form,
      { people: ["u-1", "u-9"], lead: "u-9" },
      { people },
    );
    expect(buildData(form.fields, gone)).toEqual({ people: ["u-1"] });
  });

  describe("times (engine ADR-0130)", () => {
    const one = (extra: Record<string, unknown>) => {
      const form = parseForm({
        type: "object",
        properties: { at: { type: "string", maxLength: 16, ...extra } },
      });
      if (!form.ok) throw new Error(form.reason);
      return { form, fields: form.fields, start: initialValues(form) };
    };
    const both = { format: "date-time-local" };

    it("asks for a time, or a date and a time", () => {
      expect(one({ format: "date" }).fields[0].ask).toBe("date");
      expect(one({ format: "time-local" }).fields[0].ask).toBe("time");
      expect(one(both).fields[0].ask).toBe("both");
      for (const format of ["time", "date-time", "constructor"])
        expect(
          parseForm({
            type: "object",
            properties: { at: { type: "string", maxLength: 30, format } },
          }).ok,
        ).toBe(false);
    });

    it("suggests a complete value and sends null when it is cleared", () => {
      for (const [extra, value] of [
        [{ format: "time-local", default: "09:30" }, "09:30"],
        [{ ...both, default: "2028-02-29T09:30" }, "2028-02-29T09:30"],
      ] as const) {
        const { fields, start } = one(extra);
        expect(start).toEqual({ at: value });
        expect(buildData(fields, start)).toEqual({ at: value });
        expect(buildData(fields, { at: "" })).toEqual({ at: null });
      }
    });

    it("ignores a default that is not a time", () => {
      for (const value of ["24:00", "9:30", "09:30:00", 930])
        expect(one({ format: "time-local", default: value }).start).toEqual({});
      for (const value of ["2027-02-29T09:30", "2028-02-29", "T09:30"])
        expect(one({ ...both, default: value }).start).toEqual({});
    });

    it("does not send one suggested part until the other is there", () => {
      for (const [extra, value] of [
        [{ "x-pw-default-time": "09:30" }, "T09:30"],
        [{ "x-pw-default-date": "2028-02-29" }, "2028-02-29T"],
      ] as const) {
        const { fields, start } = one({ ...both, ...extra });
        expect(start).toEqual({ at: value });
        expect(buildData(fields, start)).toEqual({});
        expect(buildData(fields, { at: "" })).toEqual({});
        const at = "2028-02-29T09:30";
        expect(buildData(fields, { at })).toEqual({ at });
      }
      // The engine refuses an unfinished answer, so it is not dropped silently.
      expect(buildData(one(both).fields, { at: "T09:30" })).toEqual({
        at: "T09:30",
      });
    });
  });

  it("does not suggest a date that was left empty before", () => {
    const form = parseForm({
      type: "object",
      properties: {
        due: { type: "string", format: "date", default: "2028-02-29" },
        ok: { type: "boolean" },
      },
    });
    expect(earlierValues(form, { ok: false }, {})).toEqual({ ok: false });
  });
});
