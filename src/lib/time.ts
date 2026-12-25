/**
 * The text that shows an instant, or null when the value is not a date. The engine sends RFC 3339
 * with a zone. The time is shown in the reader’s zone as ISO 8601 with its offset, for example
 * `2026-12-22T22:43:01+01:00`. Keep the raw value in the markup (for example in a `datetime`
 * attribute), not in the text.
 */
export function formatTime(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  // Shift to the reader’s wall-clock time, read it as UTC, then append the zone offset.
  const offset = -date.getTimezoneOffset();
  const wall = new Date(date.getTime() + offset * 60_000)
    .toISOString()
    .slice(0, 19);
  const abs = Math.abs(offset);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${wall}${offset < 0 ? "-" : "+"}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}
