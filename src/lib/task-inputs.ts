import type { Deliverables, InputRef } from "./api/types";
import { fieldText } from "./deliverables";

export interface TaskInput {
  step: string;
  /** The step's label, or its id if the definition sets none. */
  name: string;
  field: string;
  value: string;
}

/**
 * The inputs a waiting task reads, with their values from the engine's deliverables. An input with
 * no value is left out. Values are shown as text and never prefill the form.
 */
export function taskInputs(
  inputs: InputRef[],
  deliverables: Deliverables,
): TaskInput[] {
  return inputs.flatMap(({ step, field }) => {
    const value = deliverables.steps[step]?.[field];
    if (value === undefined || value === null) return [];
    return [
      {
        step,
        name: deliverables.names[step] ?? step,
        field,
        value: fieldText(value),
      },
    ];
  });
}
