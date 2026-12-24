import { getSignInMethods } from "./api/endpoints";

/** The engine's password minimum, or null until it has loaded. Shared by every password form. */
export const passwordPolicy = $state<{ minLength: number | null }>({
  minLength: null,
});

let loading: Promise<void> | null = null;

/**
 * Loads the minimum once per page. A failure is not shown here: the forms then do not block, and
 * the engine still refuses a short password. A later call tries again.
 */
export function loadPasswordMinimum(): Promise<void> {
  loading ??= getSignInMethods().then(
    (methods) => {
      passwordPolicy.minLength = methods.password_min_length;
    },
    () => {
      loading = null;
    },
  );
  return loading;
}
