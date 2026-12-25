import { describe, expect, it } from "vitest";
import { formatTime } from "./time";

describe("formatTime", () => {
  it("formats an RFC 3339 instant as ISO 8601 with the reader’s offset, to the second", () => {
    const shown = formatTime("2026-12-22T21:43:01.603793Z") ?? "";
    expect(shown).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/,
    );
    expect(Date.parse(shown)).toBe(Date.parse("2026-12-22T21:43:01Z"));
  });

  it("does not show the fractional seconds or the Z of the raw RFC 3339 text", () => {
    expect(formatTime("2026-12-22T21:43:01.603793Z")).not.toMatch(/603793|Z$/);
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
