import type { Deliverables } from "./api/types";

export interface DeliverableRow {
  step: string;
  /** The step's label, or its id if the definition sets none. */
  name: string;
  /** False when the engine returned null: the step has no record. */
  present: boolean;
  fields: DeliverableField[];
}

export interface DeliverableField {
  /** The field's title, or its name if the form sets none. */
  label: string;
  value: string;
  link: boolean;
}

/** A submitted value as text: strings as they are, other values as JSON. */
export function fieldText(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** Whether to link a value: the engine says it is a link, and it is `https` (engine ADR-0082). */
export function isLink(
  deliverables: Deliverables,
  step: string,
  field: string,
): boolean {
  const value = deliverables.steps[step]?.[field];
  return (
    (deliverables.links[step]?.includes(field) ?? false) &&
    typeof value === "string" &&
    URL.parse(value)?.protocol === "https:"
  );
}

/**
 * Turns the engine's deliverables into display rows. Values are shown as text. Nothing here
 * decides visibility or prefills forms: the engine has already filtered what this user may see.
 */
export function toRows(deliverables: Deliverables): DeliverableRow[] {
  return Object.entries(deliverables.steps).map(([step, value]) => ({
    step,
    name: deliverables.names[step] ?? step,
    present: value !== null,
    fields:
      value === null
        ? []
        : Object.entries(value)
            .filter(([, v]) => v !== null) // Cleared by the actor.
            .map(([k, v]) => ({
              label: deliverables.labels[step]?.[k] ?? k,
              value: fieldText(v),
              link: isLink(deliverables, step, k),
            })),
  }));
}
