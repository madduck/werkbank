import {
  ASKS,
  joinDateTime,
  splitDateTime,
  type Ask,
  type Field,
  type FieldKind,
} from "#lib/forms/schema";
import type { MessageKey } from "#lib/i18n/en";

export type Property = Record<string, unknown>;

export const weekdays = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

/** Preview uses simulated local calendar dates, never the actor’s clock. */
export function previewDate(
  rule: unknown,
  anchor: string,
  deadline: string,
): string | undefined {
  if (!rule || typeof rule !== "object" || Object.keys(rule).length !== 1)
    return;
  const [key, value] = Object.entries(rule)[0];
  const date = new Date(key === "days_before_deadline" ? deadline : anchor);
  if (!Number.isFinite(date.getTime())) return;
  let days: number;
  if (key === "next_weekday" && weekdays.includes(value))
    days = (weekdays.indexOf(value) - date.getUTCDay() + 7) % 7 || 7;
  else if (key === "days_from_activation" && Number.isInteger(value))
    days = value;
  else if (
    key === "days_before_deadline" &&
    Number.isInteger(value) &&
    value >= 0
  )
    days = -value;
  else return;
  if (Math.abs(days) > 365000) return;
  date.setUTCDate(date.getUTCDate() + days);
  if (date.getUTCFullYear() > 0 && date.getUTCFullYear() <= 9999)
    return date.toISOString().slice(0, 10);
}

const LENGTHS: Record<Ask, number> = { date: 10, time: 5, both: 16 };

/** The schema of a field that asks for a date, a time or both. */
export const dateProperty = (ask: Ask): Property => ({
  type: "string",
  format: Object.entries(ASKS).find(([, value]) => value === ask)![0],
  maxLength: LENGTHS[ask],
});

/** What a date field suggests: a rule or a fixed date, and a time. */
export interface DateParts {
  day?: string | Property;
  time?: string;
}

export function readDateParts(ask: Ask, property: Property): DateParts {
  const fixed = property.default as string | undefined;
  const day = property["x-pw-default-date"] as DateParts["day"];
  if (ask === "date") return { day: day ?? fixed };
  if (ask === "time") return { time: fixed };
  if (fixed === undefined)
    return { day, time: property["x-pw-default-time"] as string | undefined };
  const [date, time] = splitDateTime(fixed);
  return { day: date, time };
}

/** The keywords for a suggestion. A fixed date with a time is an ordinary `default` (ADR-0130). */
export function writeDateParts(ask: Ask, { day, time }: DateParts): Property {
  const none = {
    default: undefined,
    "x-pw-default-date": undefined,
    "x-pw-default-time": undefined,
  };
  if (ask === "time") return { ...none, default: time };
  if (ask === "date")
    return typeof day === "object"
      ? { ...none, "x-pw-default-date": day }
      : { ...none, default: day };
  return typeof day === "string" && day && time
    ? { ...none, default: joinDateTime(day, time) }
    : { ...none, "x-pw-default-date": day, "x-pw-default-time": time };
}

export interface Design {
  type: "object";
  properties: Record<string, Property>;
  required?: string[];
}

export const kinds = {
  text: "designer.kind.text",
  textarea: "designer.kind.textarea",
  integer: "designer.kind.integer",
  number: "designer.kind.number",
  date: "designer.kind.date",
  link: "designer.kind.link",
  checkbox: "designer.kind.checkbox",
  select: "designer.kind.select",
  people: "designer.kind.people",
  person: "designer.kind.person",
} satisfies Record<FieldKind | "integer", MessageKey>;
export type Kind = keyof typeof kinds;

export function newProperty(
  kind: Kind,
  participant: string,
  pool: string,
): Property {
  switch (kind) {
    case "text":
      return { type: "string", maxLength: 255 };
    case "textarea":
      return { type: "string", maxLength: 1000 };
    case "date":
      return dateProperty("date");
    case "link":
      return { type: "string", format: "uri", maxLength: 2048 };
    case "checkbox":
      return { type: "boolean" };
    case "integer":
    case "number":
      return { type: kind };
    case "select":
      return { type: "string", enum: ["Option 1", "Option 2"], maxLength: 8 };
    case "people":
      return {
        type: "array",
        items: { type: "string", maxLength: 36 },
        maxItems: 1,
        "x-pw-people": participant,
      };
    case "person":
      return { type: "string", maxLength: 36, "x-pw-person": pool };
  }
}

// The renderer reads only part of a schema. Never rebuild a property from its display field.
export function canDesign(schema: Design, fields: Field[]): boolean {
  if (
    schema.required !== undefined &&
    (!Array.isArray(schema.required) ||
      !schema.required.every(
        (name) =>
          typeof name === "string" && Object.hasOwn(schema.properties, name),
      ))
  )
    return false;
  if (
    Object.keys(schema).some(
      (key) =>
        ![
          "type",
          "properties",
          "required",
          "title",
          "description",
          "$schema",
          "$comment",
          "additionalProperties",
        ].includes(key),
    )
  )
    return false;
  return fields.every((field) => {
    const prop = schema.properties[field.name];
    // Integer keys sort numerically in JavaScript, so they cannot be reordered.
    return (
      field.name &&
      !/^\d+$/.test(field.name) &&
      (!prop.format ||
        field.kind === "date" ||
        (prop.format === "uri" && field.kind === "link")) &&
      !["oneOf", "anyOf", "allOf", "if", "not"].some((key) => key in prop) &&
      (!("enum" in prop) ||
        (field.kind === "select" &&
          field.options.length > 0 &&
          field.options.every((o) => o.value && !/[\r\n]/.test(o.value))))
    );
  });
}

/** Keep required names and dependent person selections in sync with structural edits. */
export function editFields(
  schema: Design,
  index: number,
  action: "rename" | "remove" | "duplicate" | "up" | "down",
  name?: string,
): Design {
  const entries = Object.entries(schema.properties);
  const [old, property] = entries[index];
  const required = new Set(schema.required);
  switch (action) {
    case "rename":
      if (!name || Object.hasOwn(schema.properties, name)) return schema;
      entries[index] = [name, property];
      if (required.delete(old)) required.add(name);
      for (const entry of entries) {
        if (entry[1]["x-pw-person"] === old)
          entry[1] = { ...entry[1], "x-pw-person": name };
      }
      break;
    case "remove":
      entries.splice(index, 1);
      required.delete(old);
      break;
    case "duplicate": {
      let copy = `${old}_copy`;
      while (Object.hasOwn(schema.properties, copy)) copy += "_copy";
      entries.splice(index + 1, 0, [copy, property]);
      if (required.has(old)) required.add(copy);
      break;
    }
    case "up":
    case "down":
      entries.splice(index, 1);
      entries.splice(index + (action === "up" ? -1 : 1), 0, [old, property]);
  }
  return {
    ...schema,
    properties: Object.fromEntries(entries),
    required: required.size ? [...required] : undefined,
  };
}
