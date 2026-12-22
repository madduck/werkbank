/**
 * The text that shows an instant, or null when the value is not a date. The engine sends RFC 3339
 * with a zone. The time is shown in the reader’s zone and locale. Keep the raw value in the markup
 * (for example in a `datetime` attribute), not in the text.
 */
export function formatTime(value: string): string | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString();
}
