import { API_ORIGIN, IS_SIBLING } from "#lib/config";
import { API_PATH } from "./client";

export const SIGN_IN_PATH = "/login";

/**
 * Keeps a return path on this application: one leading slash, not `//`, no backslash, no control
 * characters. Anything else becomes `/`. The engine repeats these checks, so this is for the UI.
 */
export function safeNext(raw: string | null | undefined): string {
  if (
    !raw ||
    !raw.startsWith("/") ||
    raw.startsWith("//") ||
    raw.includes("\\")
  )
    return "/";
  if ([...raw].some((c) => c.charCodeAt(0) < 32)) return "/";
  if (raw === SIGN_IN_PATH || raw.startsWith(`${SIGN_IN_PATH}?`)) return "/";
  return raw;
}

/** The Werkbank sign-in page, carrying where to go afterwards. */
export function signInPath(next: string): string {
  return `${SIGN_IN_PATH}?next=${encodeURIComponent(safeNext(next))}`;
}

export interface LoginOptions {
  /** Origin of the UI, required in sibling mode so the engine can return to it. */
  uiOrigin?: string;
  /** Origin of the engine. Defaults to the configured one. */
  apiOrigin?: string;
}

/**
 * The engine's sign-in redirect for single sign-on. It answers with a 303 to the identity
 * provider and renders nothing. Werkbank links to it from /login.
 * Same-origin: `return_to` is a path. Sibling: an absolute URL on the UI origin, which the engine
 * accepts only if that origin is on its allow-list. `failure_to` follows the same rules: a failed
 * sign-on leads to /login with a `login_error` (ADR-0122).
 * `callback` is the engine's callback as the browser reaches it. The identity provider sends the
 * code only to a URL it has registered (ADR-0104).
 */
export function loginUrl(returnTo: string, options: LoginOptions = {}): string {
  const path = safeNext(returnTo);
  const apiOrigin = options.apiOrigin ?? API_ORIGIN;
  const uiOrigin =
    options.uiOrigin ?? (IS_SIBLING ? window.location.origin : "");
  const callback = `${apiOrigin || window.location.origin}${API_PATH}/auth/callback`;
  const params = new URLSearchParams({
    return_to: `${uiOrigin}${path}`,
    failure_to: `${uiOrigin}${signInPath(path)}`,
    callback,
  });
  return `${apiOrigin}${API_PATH}/auth/login?${params.toString()}`;
}

/**
 * Sends the browser to Werkbank's sign-in page. Does nothing when already there, so the sign-in
 * page itself never redirects to itself.
 */
export function redirectToLogin(): void {
  if (window.location.pathname === SIGN_IN_PATH) return;
  window.location.assign(
    signInPath(window.location.pathname + window.location.search),
  );
}
