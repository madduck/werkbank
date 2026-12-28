import { ApiError } from "#lib/api/client";
import type { MessageKey } from "#lib/i18n/en";
import { t } from "#lib/i18n/i18n.svelte";

/** What to do about each fault the engine reports for a definition. */
const FAULTS: Record<string, MessageKey> = {
  actor_count: "designer.fault.actor_count",
  cycle: "designer.fault.cycle",
  dead_end: "designer.fault.dead_end",
  duplicate_deadline: "designer.fault.duplicate_deadline",
  duplicate_deliverable: "designer.fault.duplicate_deliverable",
  duplicate_input: "designer.fault.duplicate_input",
  duplicate_webhook: "designer.fault.duplicate_webhook",
  end_required: "designer.fault.end_required",
  invalid_actor: "designer.fault.invalid_actor",
  invalid_actor_source: "designer.fault.invalid_actor_source",
  invalid_checklist_flow: "designer.fault.invalid_checklist_flow",
  invalid_deadline: "designer.fault.invalid_deadline",
  invalid_deliverable: "designer.fault.invalid_deliverable",
  invalid_flow: "designer.fault.invalid_flow",
  invalid_form: "designer.fault.invalid_form",
  invalid_input: "designer.fault.invalid_input",
  invalid_participant: "designer.fault.invalid_participant",
  invalid_person: "designer.fault.invalid_person",
  invalid_pool: "designer.fault.invalid_pool",
  invalid_start_form: "designer.fault.invalid_start_form",
  invalid_start_rule: "designer.fault.invalid_start_rule",
  invalid_time_zone: "designer.fault.invalid_time_zone",
  invalid_webhook: "designer.fault.invalid_webhook",
  unknown_webhook_step: "designer.fault.unknown_webhook_step",
  invalid_xml: "designer.fault.invalid_xml",
  missing_start_rule: "designer.fault.missing_start_rule",
  process_count: "designer.fault.process_count",
  start_count: "designer.fault.start_count",
  undeclared_participant: "designer.fault.undeclared_participant",
  unreachable_node: "designer.fault.unreachable_node",
  unsupported_element: "designer.fault.unsupported_element",
  invalid_veto: "designer.fault.invalid_veto",
  invalid_note: "designer.fault.invalid_veto",
  invalid_close: "designer.fault.invalid_close",
  unrouted_outcome: "designer.fault.unrouted_outcome",
  invalid_outcome: "designer.fault.invalid_outcome",
  invalid_return: "designer.fault.invalid_return",
  stuck_join: "designer.fault.stuck_join",
  repeated_step: "designer.fault.repeated_step",
  too_many_routes: "designer.fault.too_many_routes",
  missing_default: "designer.fault.missing_default",
  unsupported_completion: "designer.fault.unsupported_rule",
  unsupported_quorum: "designer.fault.unsupported_rule",
  unsupported_expiry: "designer.fault.unsupported_expiry",
  invalid_escalation: "designer.fault.invalid_escalation",
};

const REFUSALS: Record<string, MessageKey> = {
  base_superseded: "designer.fault.base_superseded",
  process_exists: "designer.fault.process_exists",
  process_renamed: "designer.fault.process_renamed",
  idempotency_conflict: "designer.fault.idempotency_conflict",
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
      message: t("common.designersOnlyAction"),
      elementId,
    };
  if (status === 413)
    return { message: t("designer.fault.tooLarge"), elementId };
  if (problem === null) return null;
  if (problem === "unknown_participant")
    return {
      message: t("designer.fault.unknownParticipant", {
        name: details.participant ?? "",
      }),
      elementId,
    };
  const known = REFUSALS[problem] ?? FAULTS[problem];
  if (known) return { message: t(known), elementId };
  const text = problem.replaceAll("_", " ");
  return {
    message: details.path
      ? t("designer.fault.refusedIn", { path: details.path, problem: text })
      : t("designer.fault.refused", { problem: text }),
    elementId,
  };
}
