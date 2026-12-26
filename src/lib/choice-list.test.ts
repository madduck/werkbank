import { describe, expect, it } from "vitest";
import { filterChoices, type Choice } from "./choice-list";

const items: Choice[] = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "beta" },
  { value: "c", label: "Gamma" },
];

describe("filterChoices", () => {
  it("matches labels case-insensitively, ignoring surrounding spaces", () => {
    expect(filterChoices(items, "  BET ", 10)).toEqual({
      shown: [{ value: "b", label: "beta" }],
      total: 1,
    });
  });

  it("limits the rows it shows but counts every match", () => {
    expect(filterChoices(items, "", 2)).toEqual({
      shown: items.slice(0, 2),
      total: 3,
    });
  });

  it("finds nothing when no label contains the query", () => {
    expect(filterChoices(items, "zzz", 10)).toEqual({ shown: [], total: 0 });
  });
});
