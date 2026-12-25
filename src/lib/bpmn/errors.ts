import { ApiError } from "#lib/api/client";
import { t } from "#lib/i18n/i18n.svelte";

/**
 * The message for a diagram that could not be loaded or drawn. `load` is the XML request, and
 * `draw` is the viewer importing it. Kept apart from the viewer so it runs under vitest.
 */
export function diagramFailure(stage: "load" | "draw", error: unknown): string {
  if (stage === "draw") return t("designer.diagram.drawFailed");
  if (error instanceof ApiError && error.status === 404)
    return t("designer.diagram.notFound");
  return t("designer.diagram.loadFailed");
}
