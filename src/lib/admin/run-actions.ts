/** The longest cancel reason the engine accepts, in characters (ADR-0087). */
export const REASON_MAX = 1024;

/**
 * Why a cancel reason cannot be sent, or null when it can. Counts code points, as the engine does,
 * so an emoji counts once.
 */
export function checkReason(reason: string): string | null {
  if (reason.trim() === "") return "Enter a reason.";
  if ([...reason].length > REASON_MAX)
    return `Use ${REASON_MAX} characters or fewer.`;
  if (reason.includes("\u0000"))
    return "The reason cannot contain a NUL character.";
  return null;
}

/** The control the admin run page shows for a status, or null when none applies. */
export function runAction(status: string): "cancel" | "archive" | null {
  if (status === "running") return "cancel";
  if (status === "cancelled") return "archive";
  return null;
}
