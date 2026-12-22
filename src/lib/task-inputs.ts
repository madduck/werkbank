import type { Deliverables, InputRef } from './api/types';
import { fieldText } from './deliverables';

export interface TaskInput {
  step: string;
  field: string;
  value: string;
}

/**
 * The inputs a waiting task reads, with their values from the engine's deliverables. An input with
 * no value is left out. Values are shown as text and never prefill the form.
 */
export function taskInputs(inputs: InputRef[], deliverables: Deliverables): TaskInput[] {
  return inputs.flatMap(({ step, field }) => {
    const value = deliverables.steps[step]?.[field];
    return value === undefined || value === null ? [] : [{ step, field, value: fieldText(value) }];
  });
}
