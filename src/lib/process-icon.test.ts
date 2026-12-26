import { describe, expect, it } from "vitest";
import { iconChoices, processIcon } from "./process-icon";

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

describe("iconChoices", () => {
  it("offers every icon by its name, in name order", () => {
    const clipboard = iconChoices.find((c) => c.value === "clipboard-check");
    expect(clipboard).toEqual({
      value: "clipboard-check",
      label: "clipboard-check",
      icon: "clipboard-check",
    });
    const names = iconChoices.map((c) => c.value);
    expect(names).toEqual([...names].sort());
    expect(names.length).toBeGreaterThan(2000);
  });
});
