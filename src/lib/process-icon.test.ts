import { describe, expect, it } from "vitest";
import { processIcon } from "./process-icon";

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
