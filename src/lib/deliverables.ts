import type { Deliverables } from "./api/types";

export interface DeliverableRow {
  step: string;
  /** The step's label, or its id if the definition sets none. */
  name: string;
  /** False when the engine returned null: the step has no record. */
  present: boolean;
  /** Each field's title, or its name if the form sets none, and its value. */
  fields: Array<[string, string]>;
}

/** A submitted value as text: strings as they are, other values as JSON. */
export function fieldText(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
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
        : Object.entries(value).map(([k, v]) => [
            deliverables.labels[step]?.[k] ?? k,
            fieldText(v),
          ]),
  }));
}
