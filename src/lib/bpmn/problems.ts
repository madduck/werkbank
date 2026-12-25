import { ApiError } from "#lib/api/client";

/** What to do about each fault the engine reports for a definition. */
const FAULTS: Record<string, string> = {
  actor_count: "Choose who does this step.",
  cycle: "The steps form a loop. Remove one of the connections.",
  dead_end: "This step leads nowhere. Connect it to a next step.",
  duplicate_deliverable: "The same deliverable is listed twice.",
  duplicate_input: "The same input is listed twice.",
  duplicate_webhook: "The same webhook is listed twice.",
  end_required: "Add an end event.",
  invalid_actor:
    "People can only come from a required people field of an earlier step.",
  invalid_actor_source: "Choose who does this step.",
  invalid_checklist_flow:
    "A step can have only one connection in and one out. Use a parallel gateway to split or join.",
  invalid_deliverable:
    "A deliverable needs a field of this step's form and someone to receive it.",
  invalid_flow: "This connection is not allowed.",
  invalid_form:
    "The form is not valid. It must be a JSON Schema of type object, every string needs maxLength, and every array needs maxItems.",
  invalid_input: "An input needs a field from the form of an earlier step.",
  invalid_participant:
    "Every participant needs a unique name, and a person or group.",
  invalid_person:
    "A field for people must take its choices from a participant or from another people field.",
  invalid_pool:
    "A people field must be a list of strings that names a participant.",
  invalid_start_form: "The start form is not valid.",
  invalid_start_rule: "Choose a participant who may start this process.",
  invalid_webhook: "Choose a webhook, and at least one event for it.",
  unknown_webhook_step:
    "A webhook names a step that is not in the process. Choose its steps again.",
  invalid_xml: "The file is not valid XML.",
  missing_start_rule: "Choose a participant who may start this process.",
  process_count: "The file must contain exactly one process.",
  start_count: "The process needs exactly one start event.",
  undeclared_participant: "This step names a participant who is not declared.",
  unreachable_node: "Nothing leads to this step. Connect it.",
  unsupported_element: "The engine does not support this element. Remove it.",
};

const REFUSALS: Record<string, string> = {
  base_superseded:
    "Someone deployed a newer version. Download your work, then open the latest version and apply your changes there.",
  process_exists: "A process with this name exists. Choose another name.",
  process_renamed: "The name of a deployed process cannot change.",
  idempotency_conflict: "This deployment was already sent. Try again.",
};

export interface Fault {
  message: string;
  /** The faulty step, when the engine names one. */
  elementId: string | null;
}

/** Explains why the engine refused a definition, or null if the error says nothing about it. */
export function definitionFault(error: unknown): Fault | null {
  if (!(error instanceof ApiError)) return null;
  const { status, problem, details } = error;
  const elementId = details.element_id ?? null;
  if (status === 403)
    return {
      message: "Only designers and administrators can do this.",
      elementId,
    };
  if (status === 413)
    return { message: "The definition is too large.", elementId };
  if (problem === null) return null;
  if (problem === "unknown_participant")
    return {
      message: `The participant “${details.participant ?? ""}” names a person or group that does not exist.`,
      elementId,
    };
  const known = REFUSALS[problem] ?? FAULTS[problem];
  if (known) return { message: known, elementId };
  const where = details.path ? ` in ${details.path}` : "";
  return {
    message: `The engine refused the definition${where}: ${problem.replaceAll("_", " ")}.`,
    elementId,
  };
}
