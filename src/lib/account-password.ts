import { ApiError } from "#lib/api/client";
import type { MessageKey } from "#lib/i18n/en";

/**
 * The message for a failed change of your own password. The engine answers a wrong current
 * password with 403 and the `current_password_incorrect` problem, and a limited account with 429.
 */
export function passwordChangeMessage(e: unknown): MessageKey {
  if (!(e instanceof ApiError)) return "error.generic";
  if (e.problem === "current_password_incorrect")
    return "account.password.currentWrong";
  if (e.status === 429) return "login.rateLimited";
  if (e.status === 404) return "account.password.unavailable";
  return "error.generic";
}
