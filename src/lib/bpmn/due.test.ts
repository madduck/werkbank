import { describe, expect, it } from "vitest";
import { needsZone, readDuration, writeDuration } from "./due";

describe("durations", () => {
  it.each([
    ["PT36H", 36, "hours"],
    ["P5D", 5, "days"],
    ["P2W", 2, "weeks"],
  ] as const)("reads and writes %s", (text, amount, unit) => {
    expect(readDuration(text)).toEqual({ amount, unit });
    expect(writeDuration(amount, unit)).toBe(text);
  });

  it.each(["P1DT4H", "PT30M", "P1M", "", "soon"])(
    "does not simplify %j",
    (text) => expect(readDuration(text)).toBeNull(),
  );
});

describe("needsZone", () => {
  it("is true for calendar times and false for exact hours", () => {
    expect(needsZone({ kind: "at", text: "2026-02-28T10:30" })).toBe(true);
    expect(needsZone({ kind: "after", text: "P1DT4H" })).toBe(true);
    expect(needsZone({ kind: "after", text: "PT36H" })).toBe(false);
  });
});
