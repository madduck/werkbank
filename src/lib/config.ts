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
