import { describe, expect, it } from "vitest";
import { checkReason, runAction } from "./run-actions";

describe("checkReason", () => {
  it("rejects a blank reason", () => {
    expect(checkReason("")).toBe("Enter a reason.");
    expect(checkReason("   ")).toBe("Enter a reason.");
  });

  it("accepts one character and exactly 1024", () => {
    expect(checkReason("x")).toBeNull();
    expect(checkReason("x".repeat(1024))).toBeNull();
  });

  it("rejects 1025 characters", () => {
    expect(checkReason("x".repeat(1025))).toBe("Use 1024 characters or fewer.");
  });

  it("counts characters, not UTF-16 units", () => {
    expect(checkReason("😀".repeat(1024))).toBeNull();
    expect(checkReason("😀".repeat(1025))).toBe(
      "Use 1024 characters or fewer.",
    );
  });

  it("rejects a NUL character", () => {
    expect(checkReason("a\u0000b")).toBe(
      "The reason cannot contain a NUL character.",
    );
  });
});

describe("runAction", () => {
  it.each<[string, ReturnType<typeof runAction>]>([
    ["running", "cancel"],
    ["cancelled", "archive"],
    ["completed", null],
    ["archived", null],
  ])("maps %s to %s", (status, action) => {
    expect(runAction(status)).toBe(action);
  });
});
