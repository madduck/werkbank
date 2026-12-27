/** A rule for when a step is finished: who must act, as the engine writes it (ADR-0062). */
export type Need = "one" | "majority" | "all" | "count" | "percent";

const COUNTED = /^(count|percent)\((\d+)\)$/;

/** Reads a rule. One that this editor does not know has no `need`. */
export function readRule(expr: string): { need: Need | null; number: number } {
  const [, need, number] = COUNTED.exec(expr) ?? [];
  if (need) return { need: need as Need, number: Number(number) };
  return {
    need: ["one", "majority", "all"].includes(expr) ? (expr as Need) : null,
    number: 0,
  };
}

/** Writes a rule. Without a number, `count` and `percent` start with a sensible one. */
export function writeRule(need: Need, number?: number): string {
  if (need === "count") return `count(${number ?? 2})`;
  if (need === "percent") return `percent(${number ?? 50})`;
  return need;
}
