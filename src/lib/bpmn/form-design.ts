import type { Field, FieldKind } from "#lib/forms/schema";

export type Property = Record<string, unknown>;
export interface Design {
  type: "object";
  properties: Record<string, Property>;
  required?: string[];
}

export const kinds = {
  text: "Text",
  textarea: "Long text",
  integer: "Whole number",
  number: "Decimal number",
  date: "Date",
  checkbox: "Checkbox",
  select: "Choice",
  people: "People",
  person: "Person from a selection",
} satisfies Record<FieldKind | "integer", string>;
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
      return { type: "string", format: "date", maxLength: 10 };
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
      (!prop.format || prop.format === "date") &&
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
