import { describe, expect, it } from "vitest";
import { ApiError } from "#lib/api/client";
import { passwordChangeMessage } from "./account-password";

describe("passwordChangeMessage", () => {
  it("names a wrong current password", () => {
    const e = new ApiError(403, "current_password_incorrect", null, "x");
    expect(passwordChangeMessage(e)).toBe("account.password.currentWrong");
  });

  it("reports rate limiting and accounts without a local password", () => {
    expect(passwordChangeMessage(new ApiError(429, null, null, "x"))).toBe(
      "login.rateLimited",
    );
    expect(passwordChangeMessage(new ApiError(404, null, null, "x"))).toBe(
      "account.password.unavailable",
    );
  });

  it("falls back to a generic message for anything else", () => {
    expect(passwordChangeMessage(new ApiError(500, null, null, "x"))).toBe(
      "error.generic",
    );
    expect(passwordChangeMessage(new TypeError("network"))).toBe(
      "error.generic",
    );
  });
});
