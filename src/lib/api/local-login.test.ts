import { describe, expect, it } from "vitest";
import { localLogin } from "./local-login";

describe("localLogin", () => {
  it("posts JSON with the state-change headers and the cookie session header", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchImpl = async (url: string, init: RequestInit = {}) => {
      calls.push({ url, init });
      return new Response(null, { status: 204 });
    };
    const result = await localLogin("jane", "secret", fetchImpl, "");
    expect(result).toBe("ok");
    expect(calls[0].url).toBe("/api/v1/auth/local/login");
    expect(calls[0].init.credentials).toBe("include");
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get("X-Prozesswerk-Request")).toBe("1");
    expect(headers.get("X-Prozesswerk-Session")).toBe("cookie");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      username: "jane",
      password: "secret",
    });
  });

  it("reports a network failure as failed, not as a wrong password", async () => {
    const fetchImpl = async () => {
      throw new TypeError("network down");
    };
    expect(await localLogin("jane", "x", fetchImpl, "")).toBe("failed");
  });
});
