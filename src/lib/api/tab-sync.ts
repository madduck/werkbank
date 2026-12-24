/**
 * Coordinates token refresh across browser tabs. All tabs share one set of cookies, so one
 * successful refresh serves every tab. Without coordination, several tabs that see a 401 at once
 * each refresh, and the engine rejects the reuse of a spent refresh token.
 */

export const REFRESH_LOCK = "werkbank-refresh";
const REFRESHED_AT_KEY = "werkbank-refreshed-at";

/** The access cookie lasts five minutes. A refresh younger than this is still good. */
export const FRESH_WINDOW_MS = 20_000;

export type Lock = <T>(name: string, fn: () => Promise<T>) => Promise<T>;

/** Web Locks serialise refreshes across tabs of one origin. Without them, run directly. */
export const browserLock: Lock = (name, fn) =>
  typeof navigator !== "undefined" && navigator.locks
    ? navigator.locks.request(name, fn)
    : fn();

export function refreshedRecently(now = Date.now()): boolean {
  if (typeof localStorage === "undefined") return false;
  const at = Number(localStorage.getItem(REFRESHED_AT_KEY));
  return Number.isFinite(at) && at > 0 && now - at < FRESH_WINDOW_MS;
}

export function markRefreshed(now = Date.now()): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(REFRESHED_AT_KEY, String(now));
}
