import type { Deliverables } from './api/types';

export interface DeliverableRow {
  step: string;
  /** False when the engine returned null: the step has no record. */
  present: boolean;
  fields: Array<[string, string]>;
}

/**
 * Turns the engine's deliverables into display rows. Values are shown as text. Nothing here
 * decides visibility or prefills forms: the engine has already filtered what this user may see.
 */
export function toRows(deliverables: Deliverables): DeliverableRow[] {
  return Object.entries(deliverables.steps).map(([step, value]) => ({
    step,
    present: value !== null,
    fields:
      value === null
        ? []
        : Object.entries(value).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)])
  }));
}
