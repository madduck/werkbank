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
