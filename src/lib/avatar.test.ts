import { describe, expect, it } from "vitest";
import { avatarColour, initials } from "./avatar";

describe("initials", () => {
  it("takes the first and last word", () => {
    expect(initials("Dee van der Berg")).toBe("DB");
    expect(initials("  jane   doe ")).toBe("JD");
  });

  it("takes two letters of a single word", () => {
    expect(initials("madduck")).toBe("MA");
    expect(initials("ök")).toBe("ÖK");
  });

  it("is empty for an empty name", () => {
    expect(initials("")).toBe("");
  });
});

describe("avatarColour", () => {
  it("is the same for the same name", () => {
    expect(avatarColour("Dee")).toBe(avatarColour("Dee"));
  });

  it("varies between names", () => {
    expect(avatarColour("Dee")).not.toBe(avatarColour("Jane"));
  });
});
