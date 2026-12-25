import { getSignInMethods } from "./api/endpoints";

/**
 * The engine's password minimum, or null until it has loaded, and whether the engine has local
 * accounts at all. Shared by every password form.
 */
export const passwordPolicy = $state<{
  minLength: number | null;
  local: boolean;
}>({ minLength: null, local: false });

let loading: Promise<void> | null = null;

/**
 * Loads the policy once per page. A failure is not shown here: the forms then do not block, and
 * the engine still refuses a short password. A later call tries again.
 */
export function loadPasswordMinimum(): Promise<void> {
  loading ??= getSignInMethods().then(
    (methods) => {
      passwordPolicy.minLength = methods.password_min_length;
      passwordPolicy.local = methods.local;
    },
    () => {
      loading = null;
    },
  );
  return loading;
}
