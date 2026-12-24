import { describe, expect, it } from "vitest";
import {
  passwordHint,
  passwordTooShort,
  passwordTooShortMessage,
} from "./password-policy";

describe("passwordTooShort", () => {
  it("blocks one character below the minimum and accepts the minimum and one above", () => {
    expect(passwordTooShort("x".repeat(11), 12)).toBe(true);
    expect(passwordTooShort("x".repeat(12), 12)).toBe(false);
    expect(passwordTooShort("x".repeat(13), 12)).toBe(false);
  });

  it("does not block while the minimum is not loaded", () => {
    expect(passwordTooShort("", null)).toBe(false);
    expect(passwordTooShort("a", null)).toBe(false);
  });

  it("counts code points as the engine does, so an emoji is one character", () => {
    expect(passwordTooShort("😀".repeat(3), 4)).toBe(true);
    expect(passwordTooShort("😀".repeat(4), 4)).toBe(false);
  });

  it("does not trim surrounding whitespace, because the engine does not", () => {
    expect(passwordTooShort(" ".repeat(11) + "x", 12)).toBe(false);
    expect(passwordTooShort("x".repeat(11) + " ", 12)).toBe(false);
    expect(passwordTooShort(" ".repeat(12), 12)).toBe(false);
    expect(passwordTooShort(" ".repeat(11), 12)).toBe(true);
  });
});

describe("passwordHint", () => {
  it("states the configured minimum", () => {
    expect(passwordHint(12)).toBe("At least 12 characters.");
    expect(passwordHint(20)).toBe("At least 20 characters.");
  });

  it("uses the singular for a minimum of one", () => {
    expect(passwordHint(1)).toBe("At least 1 character.");
  });

  it("is empty while the minimum is not loaded", () => {
    expect(passwordHint(null)).toBe("");
  });
});

describe("passwordTooShortMessage", () => {
  it("names the minimum in plain English", () => {
    expect(passwordTooShortMessage(12)).toBe(
      "The password is too short. At least 12 characters.",
    );
  });
});
