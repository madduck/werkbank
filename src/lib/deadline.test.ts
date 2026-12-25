import { describe, expect, it } from "vitest";
import { formatDeadline } from "./deadline";

describe("formatDeadline", () => {
  it("gives nothing for a task without a deadline", () => {
    expect(formatDeadline(null)).toBeNull();
  });

  it("formats a deadline with a zone as ISO 8601 in the reader’s zone", () => {
    const deadline = "2026-12-31T23:59:00+01:00";
    expect(formatDeadline(deadline)).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/,
    );
    expect(Date.parse(formatDeadline(deadline) ?? "")).toBe(
      Date.parse(deadline),
    );
  });

  it("shows the same moment for the same instant in another zone", () => {
    expect(formatDeadline("2026-12-31T22:59:00Z")).toBe(
      formatDeadline("2026-12-31T23:59:00+01:00"),
    );
  });

  it("gives nothing, and does not throw, for a value that is not a date", () => {
    expect(() => formatDeadline("next tuesday")).not.toThrow();
    expect(formatDeadline("next tuesday")).toBeNull();
  });
});
