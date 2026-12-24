import { describe, expect, it } from "vitest";
import { ApiError } from "#lib/api/client";
import { definitionFault } from "./problems";

const refused = (status: number, problem: string | null, details = {}) =>
  definitionFault(new ApiError(status, problem, null, "Refused", details));

describe("definitionFault", () => {
  it("names the step and says what to do", () => {
    expect(refused(422, "actor_count", { element_id: "draft" })).toEqual({
      message: "Choose who does this step.",
      elementId: "draft",
    });
  });

  it("names an unknown participant", () => {
    const fault = refused(422, "unknown_participant", { participant: "lead" });
    expect(fault?.message).toContain("“lead”");
    expect(fault?.elementId).toBeNull();
  });

  it("falls back to the engine's code and file", () => {
    expect(
      refused(422, "file_too_large", { path: "templates/a.txt" })?.message,
    ).toBe(
      "The engine refused the definition in templates/a.txt: file too large.",
    );
  });

  it("says nothing about errors that are not about the definition", () => {
    expect(refused(503, null)).toBeNull();
    expect(definitionFault(new TypeError("offline"))).toBeNull();
  });
});
