import { t } from "#lib/i18n/i18n.svelte";

/**
 * The engine counts a password in code points (Python's `len`), not in UTF-16 units as
 * `String.length` does. Spreading the string counts code points, so emoji count as one.
 * The engine does not trim passwords, so neither does this check.
 * A null minimum means the engine's value has not loaded yet. Then the UI does not block.
 */
export function passwordTooShort(
  value: string,
  minimum: number | null,
): boolean {
  return minimum !== null && [...value].length < minimum;
}

/** The help text under a password field. Empty until the minimum has loaded. */
export function passwordHint(minimum: number | null): string {
  if (minimum === null) return "";
  return minimum === 1
    ? t("password.hintOne")
    : t("password.hint", { count: minimum });
}

/** The message shown when a password is blocked for being too short. */
export function passwordTooShortMessage(minimum: number): string {
  return t("password.tooShort", { hint: passwordHint(minimum) });
}
