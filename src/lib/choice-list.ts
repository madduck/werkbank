/** One row of a choice list. `icon` is a Lucide name; null or absent shows no icon. */
export interface Choice {
  value: string;
  label: string;
  icon?: string | null;
}

/** The choices whose label contains the query, in order: up to `limit`, and how many match. */
export function filterChoices(
  items: Choice[],
  query: string,
  limit: number,
): { shown: Choice[]; total: number } {
  const text = query.trim().toLowerCase();
  const found = items.filter((item) => item.label.toLowerCase().includes(text));
  return { shown: found.slice(0, limit), total: found.length };
}
