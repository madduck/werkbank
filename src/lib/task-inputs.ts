import type { Deliverables, InputRef } from "./api/types";
import { fieldText, isLink } from "./deliverables";
import { t } from "./i18n/i18n.svelte";

export interface TaskInput {
  step: string;
  field: string;
  /** What the reader sees above the value, such as “Summary from Draft”. */
  heading: string;
  value: string;
  link: boolean;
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
    const label = deliverables.labels[step]?.[field];
    const name = deliverables.names[step];
    return [
      {
        step,
        field,
        // A title says enough without the step's internal ID. A bare field name does not.
        heading:
          label && !name
            ? label
            : t("task.inputFrom", {
                field: label ?? field,
                step: name ?? step,
              }),
        value: fieldText(value),
        link: isLink(deliverables, step, field),
      },
    ];
  });
}
