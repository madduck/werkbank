import { describe, expect, it } from "vitest";
import { newProcess } from "./new-process";

describe("newProcess", () => {
  it("sets the process zone to the browser's zone", () => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(newProcess("a-b")).toContain(`pw:timeZone="${zone}"`);
  });
});
