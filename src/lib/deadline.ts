/**
 * The text that shows a task deadline, or null when there is nothing to show. The engine sends
 * RFC 3339 with a zone. The time is shown in the reader's zone, as the app shows its other dates.
 */
export function formatDeadline(deadline: string | null): string | null {
  if (deadline === null) return null;
  const date = new Date(deadline);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString();
}
