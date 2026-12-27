// Renders the subset of JSON Schema that Werkbank can show. Anything else is reported as
// unsupported rather than guessed at, and the step is handed to the CLI instead.
// The engine validates every submission; this module only shapes the inputs.

import type { Person } from "#lib/api/types";
import type { MessageKey } from "#lib/i18n/en";
import { t } from "#lib/i18n/i18n.svelte";

/** `people` is an array drawn from a pool (`x-pw-people`); `person` names one of those people. */
export type FieldKind =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "link"
  | "checkbox"
  | "select"
  | "people"
  | "person";

/** What a `date` field asks for, by the `format` of its schema (engine ADR-0130). */
export const ASKS = {
  date: "date",
  "time-local": "time",
  "date-time-local": "both",
} as const;
export type Ask = (typeof ASKS)[keyof typeof ASKS];

export interface SelectOption {
  value: string;
  label: string;
}

export interface Field {
  name: string;
  label: string;
  description?: string;
  kind: FieldKind;
  /** The static default (JSON Schema `default`). A read-only field always submits it. */
  defaultValue?: string | number | boolean;
  /** For `date`: whether it asks for a date, a time or both. */
  ask?: Ask;
  /** For `date` that asks for both: the one part that is suggested, as `2028-02-29T` or `T09:30`. */
  suggestion?: string;
  /** Fixed to `defaultValue` for every run (`x-pw-read-only`). */
  readOnly?: boolean;
  /** Kept in the folded "Internals" section (`x-pw-internal`). */
  internal?: boolean;
  required: boolean;
  numeric: boolean;
  integer?: boolean;
  minimum?: number;
  maximum?: number;
  maxLength?: number;
  options: SelectOption[];
  /** For `people`: only one person can be chosen, so the field is a dropdown. */
  single?: boolean;
  /** For `person`: the `people` field whose chosen people it must be one of. */
  of?: string;
}

export type ParsedForm =
  { ok: true; fields: Field[] } | { ok: false; reason: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const num = (value: unknown): number | undefined =>
  typeof value === "number" ? value : undefined;

export function parseForm(schema: Record<string, unknown> | null): ParsedForm {
  if (schema === null) return { ok: true, fields: [] };
  if (schema.type !== "object" || !isRecord(schema.properties)) {
    return {
      ok: false,
      reason: t("form.unsupportedLayout"),
    };
  }
  const required = new Set(
    Array.isArray(schema.required)
      ? schema.required.filter((x): x is string => typeof x === "string")
      : [],
  );
  const fields: Field[] = [];
  for (const [name, prop] of Object.entries(schema.properties)) {
    const field = parseField(name, prop, required.has(name));
    if (!field) {
      return {
        ok: false,
        reason: t("form.unsupportedField", { name }),
      };
    }
    fields.push(field);
  }
  return { ok: true, fields };
}

export function initialValues(form: ParsedForm): Record<string, unknown> {
  return Object.fromEntries(
    form.ok
      ? form.fields.flatMap((f) => {
          const value = f.defaultValue ?? f.suggestion;
          return value !== undefined ? [[f.name, value]] : [];
        })
      : [],
  );
}

/**
 * The reader's own earlier answers as form values, for a step that opened again (ADR-0124). People
 * who can no longer be chosen are left out, because the form could not show them.
 */
export function earlierValues(
  form: ParsedForm,
  previous: Record<string, unknown>,
  candidates: Record<string, Person[]>,
): Record<string, unknown> {
  if (!form.ok) return {};
  const values: Record<string, unknown> = {};
  for (const field of form.fields) {
    if (field.readOnly) {
      values[field.name] = field.defaultValue;
      continue;
    }
    const value = previous[field.name];
    if (value === undefined) continue;
    values[field.name] =
      field.kind === "people" && Array.isArray(value)
        ? value.filter((id) =>
            candidates[field.name]?.some((person) => person.id === id),
          )
        : value;
  }
  return values;
}

function parseField(
  name: string,
  prop: unknown,
  required: boolean,
): Field | null {
  const field = parseKind(name, prop, required);
  if (!field || !isRecord(prop)) return field;
  if (field.kind !== "date" && prop.default !== undefined) {
    if (!fitsKind(field, prop.default)) return null;
    field.defaultValue = prop.default;
  }
  return {
    ...field,
    internal: prop["x-pw-internal"] === true,
    // Without a static default there is nothing to fix the field to.
    readOnly:
      prop["x-pw-read-only"] === true &&
      field.defaultValue !== undefined &&
      field.defaultValue !== "",
  };
}

/** A default must have the field's own type and fit its limits, or the field is unsupported. */
function fitsKind(
  field: Field,
  value: unknown,
): value is string | number | boolean {
  switch (field.kind) {
    case "text":
    case "textarea":
    case "link":
      return (
        typeof value === "string" && [...value].length <= (field.maxLength ?? 0)
      );
    case "number":
      return (
        typeof value === "number" &&
        (!field.integer || Number.isInteger(value)) &&
        value >= (field.minimum ?? -Infinity) &&
        value <= (field.maximum ?? Infinity)
      );
    case "checkbox":
      return typeof value === "boolean";
    case "select":
      return (
        typeof value === "string" &&
        field.options.some((o) => o.value === value)
      );
    default:
      return false;
  }
}

const isDay = (value: unknown): value is string =>
  typeof value === "string" &&
  /^(?!0000)\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().startsWith(value);

const isTime = (value: unknown): value is string =>
  typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/** Splits the value of a field that asks for a date and a time. Either part can be blank. */
export function splitDateTime(value: unknown): [day: string, time: string] {
  const [day, time = ""] = typeof value === "string" ? value.split("T") : [""];
  return [day, time];
}

/** Joins the two parts. Without either, the field is blank. */
export const joinDateTime = (day: string, time: string): string =>
  day || time ? `${day}T${time}` : "";

/** Reads what a date field suggests. The engine has resolved relative dates (ADR-0113). */
function dateDefault(
  ask: Ask,
  prop: Record<string, unknown>,
): Pick<Field, "defaultValue" | "suggestion"> {
  const value = prop.default;
  if (ask === "date") return { defaultValue: isDay(value) ? value : undefined };
  if (ask === "time")
    return { defaultValue: isTime(value) ? value : undefined };
  const [day, time] = splitDateTime(value);
  if (isDay(day) && isTime(time)) return { defaultValue: `${day}T${time}` };
  const part = joinDateTime(
    isDay(prop["x-pw-default-date"]) ? prop["x-pw-default-date"] : "",
    isTime(prop["x-pw-default-time"]) ? prop["x-pw-default-time"] : "",
  );
  return { suggestion: part || undefined };
}

function parseKind(
  name: string,
  prop: unknown,
  required: boolean,
): Field | null {
  if (!isRecord(prop) || "$ref" in prop) return null;
  const base = {
    name,
    label: typeof prop.title === "string" ? prop.title : name,
    description:
      typeof prop.description === "string" ? prop.description : undefined,
    required,
    numeric: false,
    options: [] as SelectOption[],
  };

  if (prop.type === "boolean") return { ...base, kind: "checkbox" };

  if (prop.type === "array" && typeof prop["x-pw-people"] === "string") {
    return isRecord(prop.items) && prop.items.type === "string"
      ? { ...base, kind: "people", single: prop.maxItems === 1 }
      : null;
  }

  if (prop.type === "string" && typeof prop["x-pw-person"] === "string") {
    return { ...base, kind: "person", of: prop["x-pw-person"] };
  }

  if (prop.type === "integer" || prop.type === "number") {
    return {
      ...base,
      kind: "number",
      numeric: true,
      integer: prop.type === "integer",
      minimum: num(prop.minimum),
      maximum: num(prop.maximum),
    };
  }

  if (prop.type === "string") {
    if (
      Array.isArray(prop.enum) &&
      prop.enum.every((v) => typeof v === "string") &&
      new Set(prop.enum).size === prop.enum.length
    ) {
      const options = (prop.enum as string[]).map((value) => ({
        value,
        label: value,
      }));
      return { ...base, kind: "select", options };
    }
    if (typeof prop.format === "string" && Object.hasOwn(ASKS, prop.format)) {
      const ask = ASKS[prop.format as keyof typeof ASKS];
      return { ...base, kind: "date", ask, ...dateDefault(ask, prop) };
    }
    if (prop.format !== undefined && prop.format !== "uri") return null;
    // The engine requires an explicit maxLength on every string (threat T-07).
    const maxLength = num(prop.maxLength);
    if (maxLength === undefined) return null;
    if (prop.format === "uri") return { ...base, kind: "link", maxLength };
    return { ...base, kind: maxLength > 255 ? "textarea" : "text", maxLength };
  }

  return null;
}

/**
 * Builds the submitted data. Blank values are left out, because the engine treats an empty
 * string, null or empty list as unanswered (ADR-0032). A false checkbox is an answer and is kept.
 * A cleared field with a default is sent as null, because the engine fills in the default of a
 * field that is left out (ADR-0126). A suggested date without a time, or the reverse, is not an
 * answer until the person adds the other part.
 */
export function buildData(
  fields: Field[],
  values: Record<string, unknown>,
): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const field of fields) {
    // A read-only field submits its static default, whatever the form holds.
    const raw = field.readOnly ? field.defaultValue : values[field.name];
    if (field.kind === "checkbox") {
      data[field.name] = raw === true;
      continue;
    }
    if (field.kind === "people") {
      if (Array.isArray(raw) && raw.length > 0) data[field.name] = raw;
      continue;
    }
    if (field.kind === "person") {
      // The engine refuses a person who is not in the chosen people, so drop a stale choice here.
      const chosen = values[field.of ?? ""];
      if (
        typeof raw === "string" &&
        raw !== "" &&
        Array.isArray(chosen) &&
        chosen.includes(raw)
      ) {
        data[field.name] = raw;
      }
      continue;
    }
    if (raw !== undefined && raw === field.suggestion) continue;
    if (raw === undefined || raw === null || raw === "") {
      if (field.defaultValue !== undefined && field.defaultValue !== "")
        data[field.name] = null;
      continue;
    }
    if (field.numeric) {
      const n = Number(raw);
      // Leave unparseable input as sent, so the engine reports a type error for that field.
      data[field.name] = Number.isFinite(n) ? n : raw;
    } else {
      data[field.name] = raw;
    }
  }
  return data;
}

/** Lists the people to choose from. With `only`, keeps those whose IDs are in it. */
export function personOptions(
  people: Person[],
  only?: unknown,
): SelectOption[] {
  const ids = Array.isArray(only) ? only : null;
  return people
    .filter((p) => ids === null || ids.includes(p.id))
    .map((p) => ({ value: p.id, label: p.display_name }));
}

const ERROR_KEY: Record<string, MessageKey> = {
  required: "form.error.required",
  maxLength: "form.error.maxLength",
  minimum: "form.error.minimum",
  maximum: "form.error.maximum",
  enum: "form.error.enum",
  type: "form.error.enter",
  format: "form.error.enter",
  not_member: "form.error.notMember",
  read_only: "form.error.readOnly",
  unexpected: "form.error.unexpected",
};

/** Maps an engine validator code to text. The engine never sends the submitted value back. */
export function describeFieldError(code: string, kind?: FieldKind): string {
  if (code === "format" && kind === "link") return t("form.error.link");
  const key = ERROR_KEY[code];
  return key ? t(key) : t("form.error.invalid");
}
