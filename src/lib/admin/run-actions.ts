import { t } from "#lib/i18n/i18n.svelte";

/** The longest cancel reason the engine accepts, in characters (ADR-0087). */
export const REASON_MAX = 1024;

/**
 * Why a cancel reason cannot be sent, or null when it can. Counts code points, as the engine does,
 * so an emoji counts once.
 */
export function checkReason(reason: string): string | null {
  if (reason.trim() === "") return t("reason.required");
  if ([...reason].length > REASON_MAX)
    return t("reason.tooLong", { max: REASON_MAX });
  if (reason.includes("\u0000")) return t("reason.nul");
  return null;
}

/** The control the admin run page shows for a status, or null when none applies. */
export function runAction(status: string): "cancel" | "archive" | null {
  if (status === "running") return "cancel";
  if (status === "cancelled") return "archive";
  return null;
}
