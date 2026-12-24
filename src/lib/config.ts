/**
 * Origin of the engine, without a trailing slash. Empty means the UI and the engine share an
 * origin, which is the default and what `npm run dev` uses through the Vite proxy.
 * Set at build time with PUBLIC_API_ORIGIN.
 */
export const API_ORIGIN = (import.meta.env.PUBLIC_API_ORIGIN ?? '').replace(/\/$/, '');

/** True when the UI is on a sibling host and must send absolute URLs to the engine. */
export const IS_SIBLING = API_ORIGIN !== '';

/**
 * Which sign-in methods /login offers. The engine has no endpoint that reports them yet
 * (see AGENTS.md §16), so these are build-time flags that must match the engine's settings.
 */
export const AUTH_SSO = (import.meta.env.PUBLIC_AUTH_SSO ?? 'true') !== 'false';
export const AUTH_LOCAL = import.meta.env.PUBLIC_AUTH_LOCAL === 'true';

/**
 * How long a toast stays on screen, in seconds. Set at build time with PUBLIC_TOAST_SECONDS.
 * A value that is not a positive number falls back to 5.
 */
const toastSeconds = Number(import.meta.env.PUBLIC_TOAST_SECONDS);
export const TOAST_SECONDS = Number.isFinite(toastSeconds) && toastSeconds > 0 ? toastSeconds : 5;
