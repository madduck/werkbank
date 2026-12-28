import type { Values } from "./extensions";

/**
 * When a step is due, as its boundary timer says it (engine ADR-0125). `after` is a duration from
 * when the step opens, and `at` is a local time in the process's time zone.
 */
export interface Due {
  kind: "after" | "at";
  text: string;
}

/**
 * What happens each time the due date passes (engine ADR-0131). First each of `assigns` gets the
 * step, `within` a time of their own. If it `ends`, the run then follows the arrow from the clock.
 */
export interface Escalation {
  assigns: Values[];
  ends: boolean;
}

export type Unit = "hours" | "days" | "weeks";

/** The amount and unit of a duration with one unit, or null for one that combines several. */
export function readDuration(
  text: string,
): { amount: number; unit: Unit } | null {
  const [, hours, days, weeks] =
    /^(?:PT(\d+)H|P(\d+)D|P(\d+)W)$/.exec(text.trim()) ?? [];
  if (hours) return { amount: Number(hours), unit: "hours" };
  if (days) return { amount: Number(days), unit: "days" };
  if (weeks) return { amount: Number(weeks), unit: "weeks" };
  return null;
}

export function writeDuration(amount: number, unit: Unit): string {
  return unit === "hours"
    ? `PT${amount}H`
    : `P${amount}${unit === "days" ? "D" : "W"}`;
}

/** Whether the time only has a meaning in a time zone. An exact number of hours does not need one. */
export const needsZone = (due: Due) =>
  due.kind === "at" || /[DW]/.test(due.text);
