export const TOAST_KEY = "werkbank-toast-seconds";
const DEFAULT_SECONDS = 5;

/** The durations the user can choose, in seconds. */
export const TOAST_CHOICES = [3, 5, 10, 20] as const;

/** `error` is announced as an alert. `warning` and `status` are polite. */
export type ToastKind = "status" | "warning" | "error";

export interface Toast {
  id: number;
  message: string;
  kind: ToastKind;
  /** Set when the time ran out, so the view can let it fall rather than fade. */
  expired?: boolean;
}

class ToastSettings {
  seconds = $state(DEFAULT_SECONDS);

  constructor() {
    if (typeof localStorage !== "undefined") {
      const saved = Number(localStorage.getItem(TOAST_KEY));
      if ((TOAST_CHOICES as readonly number[]).includes(saved))
        this.seconds = saved;
    }
  }

  /** Chooses a duration, or null for the default. */
  set(seconds: number | null) {
    this.seconds = seconds ?? DEFAULT_SECONDS;
    if (typeof localStorage === "undefined") return;
    if (seconds === null) localStorage.removeItem(TOAST_KEY);
    else localStorage.setItem(TOAST_KEY, String(seconds));
  }
}

/** How long a toast stays on screen. Cached in this browser; see synced-settings.ts. */
export const toastSettings = new ToastSettings();

/** The toasts on screen, oldest first. Shown by Toaster.svelte. */
export const toasts: Toast[] = $state([]);

interface Timer {
  handle?: ReturnType<typeof setTimeout>;
  /** Milliseconds left when the timer last started. */
  left: number;
  startedAt: number;
}

const timers = new Map<number, Timer>();
let nextId = 0;

/** Shows a message and returns its id. A status or warning is removed after the time chosen in toastSettings; an error stays until dismissed. */
export function showToast(message: string, kind: ToastKind = "status") {
  const id = ++nextId;
  toasts.push({ id, message, kind });
  if (kind === "error") return id;
  timers.set(id, { left: toastSettings.seconds * 1000, startedAt: 0 });
  resumeToast(id);
  return id;
}

/** Stops the countdown while the pointer or keyboard focus is on the toast. */
export function pauseToast(id: number) {
  const t = timers.get(id);
  if (!t || t.handle === undefined) return;
  clearTimeout(t.handle);
  t.handle = undefined;
  t.left -= Date.now() - t.startedAt;
}

/** Starts the countdown again with the time that was left. */
export function resumeToast(id: number) {
  const t = timers.get(id);
  if (!t || t.handle !== undefined) return;
  t.startedAt = Date.now();
  t.handle = setTimeout(() => expireToast(id), t.left);
}

/** Removes a toast whose time is up. Marks it first, so the view can animate it differently. */
export function expireToast(id: number) {
  const toast = toasts.find((x) => x.id === id);
  if (toast) toast.expired = true;
  dismissToast(id);
}

/** Removes a toast. Does nothing if it has already gone. */
export function dismissToast(id: number) {
  const t = timers.get(id);
  if (t?.handle !== undefined) clearTimeout(t.handle);
  timers.delete(id);
  const i = toasts.findIndex((x) => x.id === id);
  if (i !== -1) toasts.splice(i, 1);
}
