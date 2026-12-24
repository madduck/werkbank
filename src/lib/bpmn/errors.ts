import { ApiError } from "#lib/api/client";

/**
 * The message for a diagram that could not be loaded or drawn. `load` is the XML request, and
 * `draw` is the viewer importing it. Kept apart from the viewer so it runs under vitest.
 */
export function diagramFailure(stage: "load" | "draw", error: unknown): string {
  if (stage === "draw")
    return "The diagram could not be shown. The BPMN text under Stored files is still available.";
  if (error instanceof ApiError && error.status === 404)
    return "The diagram was not found.";
  return "Could not load the diagram.";
}
