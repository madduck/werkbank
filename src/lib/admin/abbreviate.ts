/** One name, or the first name with a count of the rest: "Finance, and 2 more…". */
export function abbreviate(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names[0]}, and ${names.length - 1} more…`;
}
