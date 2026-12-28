import { t } from "#lib/i18n/i18n.svelte";
import type { MessageKey } from "#lib/i18n/en";
import type { ActiveStep, NextEscalation } from "./api/types";
import { formatTime } from "./time";

/** What happens to an open step at its due date. */
export const AFTERWARDS: Record<NonNullable<NextEscalation>, MessageKey> = {
  assign: "common.thenOthers",
  end: "common.thenEnds",
};

/** Whether an open step should be done by now. */
export function isOverdue(deadline: string | null): boolean {
  return deadline !== null && Date.parse(deadline) < Date.now();
}

/**
 * Says when an open step is due, or since when it is overdue. Null when there is nothing to show.
 * The engine sends RFC 3339 with a zone. The time is shown in the reader’s zone, as the app shows
 * its other dates.
 */
export function dueText(deadline: string | null): string | null {
  const date = deadline === null ? null : formatTime(deadline);
  if (date === null) return null;
  return t(isOverdue(deadline) ? "common.overdue" : "common.due", { date });
}

/** The name of an open step, marked when it is overdue. */
export function stepLabel(step: ActiveStep): string {
  const name = step.name ?? step.id;
  return isOverdue(step.deadline_at)
    ? t("common.stepOverdue", { step: name })
    : name;
}
