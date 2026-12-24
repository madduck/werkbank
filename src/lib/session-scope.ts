/**
 * Deliverables and other reference data belong to the user who loaded them. When the signed-in
 * user changes, that data must be dropped. Sign-out also reloads the page, which clears memory,
 * but a check here covers any in-page change.
 */
export function mustClear(
  loadedFor: string | null,
  currentUserId: string,
): boolean {
  return loadedFor !== null && loadedFor !== currentUserId;
}
