import type { CurrentUser, DefinitionView } from "#lib/api/types";

/** Whether the engine lets this account read, validate and deploy definitions (engine ADR-0035). */
export function canEditDefinitions(user: CurrentUser): boolean {
  return user.is_admin || user.groups.includes("Designers");
}

/**
 * The latest version of each process. The engine lists the newest deployment first, so the first
 * version of a name is its latest.
 */
export function latestVersions(rows: DefinitionView[]): DefinitionView[] {
  const seen = new Set<string>();
  return rows.filter((d) => !seen.has(d.name) && seen.add(d.name));
}
