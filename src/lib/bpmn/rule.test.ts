import { describe, expect, it } from "vitest";
import { readRule, writeRule } from "./rule";

describe("rules", () => {
  it.each([
    ["one", "one", 0],
    ["majority", "majority", 0],
    ["all", "all", 0],
    ["count(3)", "count", 3],
    ["percent(60)", "percent", 60],
  ] as const)("reads and writes %s", (expr, need, number) => {
    expect(readRule(expr)).toEqual({ need, number });
    expect(writeRule(need, number)).toBe(expr);
  });

  it("starts with a sensible number", () => {
    expect(writeRule("count")).toBe("count(2)");
    expect(writeRule("percent")).toBe("percent(50)");
  });

  it("does not guess an unknown rule", () => {
    expect(readRule("min(2, all)").need).toBeNull();
  });
});
