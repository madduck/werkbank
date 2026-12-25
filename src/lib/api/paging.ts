/**
 * Helpers for the engine's cursor-paged lists. The cursor is opaque: pass back exactly what the
 * engine sent, and never parse it.
 */

/** Adds the rows of a later page after the rows already shown, keeping the engine's order. */
export function appendPage<T>(rows: T[], page: { items: T[] }): T[] {
  return [...rows, ...page.items];
}

/** A list has more pages while the engine sends a cursor. */
export function hasMore(cursor: string | null): boolean {
  return cursor !== null;
}

export interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

/** Reads pages from the start until there are `count` rows or no more pages. Reads at least one. */
export async function readPages<T>(
  read: (cursor: string | null) => Promise<Page<T>>,
  count: () => number,
): Promise<Page<T>> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const page: Page<T> = await read(cursor);
    items.push(...page.items);
    cursor = page.next_cursor;
  } while (cursor !== null && items.length < count());
  return { items, next_cursor: cursor };
}
