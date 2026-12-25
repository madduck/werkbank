import { tick } from "svelte";

/**
 * Puts the focus where a person can go on after a refused form: the first invalid field, or the
 * submit button. A form that is gone leaves it to `fallback`, such as the heading. The fields and
 * the button are disabled while a form is sent, and a disabled control loses the focus. Call this
 * once they are enabled again.
 */
export async function focusAfterRefusal(
  form: () => HTMLFormElement | undefined,
  fallback?: () => HTMLElement | undefined,
): Promise<void> {
  await tick();
  const open = form();
  const target =
    open?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
    open?.querySelector<HTMLElement>('[type="submit"]') ??
    fallback?.();
  target?.focus();
}
