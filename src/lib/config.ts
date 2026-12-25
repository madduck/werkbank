/**
 * Origin of the engine, without a trailing slash. Empty means the UI and the engine share an
 * origin, which is the default and what `npm run dev` uses through the Vite proxy.
 * Set at build time with PUBLIC_API_ORIGIN.
 */
export const API_ORIGIN = (import.meta.env.PUBLIC_API_ORIGIN ?? "").replace(
  /\/$/,
  "",
);

/** True when the UI is on a sibling host and must send absolute URLs to the engine. */
export const IS_SIBLING = API_ORIGIN !== "";

/**
 * Which sign-in methods /login offers. These build-time flags must match the engine's settings.
 * The engine also reports them at `GET /auth/methods`, but /login does not read that yet.
 */
export const AUTH_SSO = (import.meta.env.PUBLIC_AUTH_SSO ?? "true") !== "false";
export const AUTH_LOCAL = import.meta.env.PUBLIC_AUTH_LOCAL === "true";
