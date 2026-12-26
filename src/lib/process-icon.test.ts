import { describe, expect, it } from "vitest";
import { matchingIcons, processIcon } from "./process-icon";

describe("processIcon", () => {
  it("returns the Lucide icon that the process names", async () => {
    expect(await processIcon("clipboard-check")).not.toBe(
      await processIcon("workflow"),
    );
  });

  it.each([null, "no-such-icon", "../../package", "Clipboard-Check"])(
    "falls back to the generic icon for %j",
    async (name) => {
      expect(await processIcon(name)).toBe(await processIcon("workflow"));
    },
  );
});

describe("matchingIcons", () => {
  it("finds the icons whose names contain the query, in name order", () => {
    const { shown, total } = matchingIcons("  Clipboard-Check ", 60);
    expect(shown).toContain("clipboard-check");
    expect(shown.every((name) => name.includes("clipboard-check"))).toBe(true);
    expect(total).toBe(shown.length);
  });

  it("limits the names it shows but counts every match", () => {
    const { shown, total } = matchingIcons("", 5);
    expect(shown).toHaveLength(5);
    expect(total).toBeGreaterThan(5);
  });

  it("finds nothing for a query that no icon contains", () => {
    expect(matchingIcons("zzz-no-icon", 60)).toEqual({ shown: [], total: 0 });
  });
});
