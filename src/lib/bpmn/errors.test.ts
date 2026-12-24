import { describe, expect, it } from "vitest";
import { ApiError } from "#lib/api/client";
import { diagramFailure } from "./errors";

describe("diagramFailure", () => {
  it("says the diagram was not found when the XML returns 404", () => {
    expect(
      diagramFailure("load", new ApiError(404, null, null, "Not found")),
    ).toBe("The diagram was not found.");
  });

  it("gives a generic load message for other load failures", () => {
    expect(diagramFailure("load", new TypeError("network"))).toBe(
      "Could not load the diagram.",
    );
    expect(diagramFailure("load", new ApiError(503, null, null, "Down"))).toBe(
      "Could not load the diagram.",
    );
  });

  it("reports a drawing failure the same way whatever the cause", () => {
    const message = diagramFailure("draw", new Error("Unparsable XML"));
    expect(message).toBe(
      "The diagram could not be shown. The BPMN text under Stored files is still available.",
    );
    expect(
      diagramFailure("draw", new ApiError(404, null, null, "Not found")),
    ).toBe(message);
  });
});
