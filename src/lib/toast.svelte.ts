import { TOAST_SECONDS } from './config';

export interface Toast {
  id: number;
  message: string;
}

/** The toasts on screen, oldest first. Shown by Toaster.svelte. */
export const toasts: Toast[] = $state([]);

let nextId = 0;

/** Shows a message, and removes it after TOAST_SECONDS. */
export function showToast(message: string) {
  const id = ++nextId;
  toasts.push({ id, message });
  setTimeout(() => dismissToast(id), TOAST_SECONDS * 1000);
}

/** Removes a toast. Does nothing if it has already gone, for example after its timer ran out. */
export function dismissToast(id: number) {
  const i = toasts.findIndex((t) => t.id === id);
  if (i !== -1) toasts.splice(i, 1);
}
