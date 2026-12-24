import { describe, expect, it } from "vitest";
import { formatTime } from "./time";

describe("formatTime", () => {
  it("formats an RFC 3339 instant with fractional seconds in the reader’s locale", () => {
    const value = "2026-12-22T21:43:01.603793Z";
    expect(formatTime(value)).toBe(new Date(value).toLocaleString());
  });

  it("does not show the raw RFC 3339 text", () => {
    expect(formatTime("2026-12-22T21:43:01.603793Z")).not.toMatch(
      /T21:43|603793|Z$/,
    );
  });

  it("shows the same moment for the same instant in another zone", () => {
    expect(formatTime("2026-12-22T20:43:01Z")).toBe(
      formatTime("2026-12-22T21:43:01+01:00"),
    );
  });

  it("gives nothing, and does not throw, for a value that is not a date", () => {
    expect(() => formatTime("next tuesday")).not.toThrow();
    expect(formatTime("next tuesday")).toBeNull();
  });
});
