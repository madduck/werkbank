/**
 * The engine's BPMN extensions for bpmn-moddle, so the editor can read and write them. The engine's
 * docs/processes.md describes each one.
 */
const attributes = (...names: string[]) =>
  names.map((name) => ({ name, isAttr: true, type: "String" }));
const text = [{ name: "text", isBody: true, type: "String" }];
const type = (name: string, properties: object[]) => ({
  name,
  superClass: ["Element"],
  properties,
});

export const PROZESSWERK = {
  name: "Prozesswerk",
  prefix: "pw",
  uri: "https://prozesswerk.example/ns",
  xml: { tagAlias: "lowerCase" },
  types: [
    // Attributes that the engine adds to elements of BPMN itself.
    {
      name: "Process",
      extends: ["bpmn:Process"],
      properties: attributes("timeZone"),
    },
    {
      name: "SequenceFlow",
      extends: ["bpmn:SequenceFlow"],
      properties: attributes("outcome"),
    },
    type("Participants", [
      { name: "items", type: "Participant", isMany: true },
    ]),
    type("Participant", [
      ...attributes("name", "person", "provider", "group"),
      { name: "members", type: "Member", isMany: true },
    ]),
    type("Member", attributes("person", "provider")),
    type("StartRule", attributes("kind", "ref")),
    type("Webhook", attributes("name", "events")),
    type("Icon", attributes("name")),
    type("StartForm", text),
    type("Escalation", [{ name: "items", type: "Assign", isMany: true }]),
    type("Assign", attributes("source", "ref", "within")),
    type("Actor", attributes("source", "ref", "step", "field")),
    type("Label", attributes("action", "done")),
    type("Completion", attributes("expr")),
    type("Quorum", attributes("expr")),
    type("Form", text),
    type("Input", attributes("step", "field")),
    type("Deliverable", attributes("field", "recipient")),
    type("Proxy", []),
    type("Veto", []),
    type("Note", []),
    type("Close", attributes("source", "ref")),
  ],
};

/** Participants are read and written with their members, by `Item.participants` and `Editor.setParticipants`. */
export type ExtensionType =
  | "StartRule"
  | "Webhook"
  | "Icon"
  | "StartForm"
  | "Actor"
  | "Label"
  | "Completion"
  | "Quorum"
  | "Form"
  | "Input"
  | "Deliverable"
  | "Proxy"
  | "Veto"
  | "Note"
  | "Close";

/** The attributes of one extension. A form keeps its JSON in `text`. */
export type Values = Record<string, string>;

/**
 * A participant: a person or a group, or a people list with its members. A people list has no
 * person or group, and its members are `Values` with `person` and an optional `provider`.
 */
export interface Participant {
  name?: string;
  person?: string;
  provider?: string;
  group?: string;
  members: Values[];
}

export interface FormField {
  name: string;
  /** Whether the answer names people, who can then do a later step. */
  people: boolean;
}

/** The top-level fields of a JSON Schema form. A form that cannot be read has none. */
export function formFields(schema: string): FormField[] {
  let form: unknown;
  try {
    form = JSON.parse(schema);
  } catch {
    return [];
  }
  const properties = (form as { properties?: unknown } | null)?.properties;
  if (typeof properties !== "object" || properties === null) return [];
  return Object.entries(properties).map(([name, field]) => ({
    name,
    people:
      typeof field === "object" &&
      field !== null &&
      ("x-pw-people" in field || "x-pw-person" in field),
  }));
}
