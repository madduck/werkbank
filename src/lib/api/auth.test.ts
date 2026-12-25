import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loginUrl, safeNext, signInPath } from "./auth";
import { localLoginResult } from "./local-login";

describe("loginUrl, same origin", () => {
  const opts = { apiOrigin: "", uiOrigin: "" };
  const callback = encodeURIComponent(
    "http://localhost:5174/api/v1/auth/callback",
  );

  beforeEach(() => {
    vi.stubGlobal("window", { location: { origin: "http://localhost:5174" } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns to a same-origin path and names the callback on the page origin", () => {
    expect(loginUrl("/tasks/abc", opts)).toBe(
      `/api/v1/auth/login?return_to=%2Ftasks%2Fabc&failure_to=%2Flogin%3Fnext%3D%252Ftasks%252Fabc&callback=${callback}`,
    );
  });

  it("refuses protocol-relative and absolute targets", () => {
    expect(loginUrl("//evil.example", opts)).toBe(
      `/api/v1/auth/login?return_to=%2F&failure_to=%2Flogin%3Fnext%3D%252F&callback=${callback}`,
    );
    expect(loginUrl("https://evil.example", opts)).toBe(
      `/api/v1/auth/login?return_to=%2F&failure_to=%2Flogin%3Fnext%3D%252F&callback=${callback}`,
    );
  });
});

describe("loginUrl, sibling origin", () => {
  it("sends the engine to the UI origin with an absolute return_to", () => {
    const url = loginUrl("/tasks/abc", {
      apiOrigin: "https://api.example.org",
      uiOrigin: "https://ui.example.org",
    });
    expect(url).toBe(
      "https://api.example.org/api/v1/auth/login?return_to=https%3A%2F%2Fui.example.org%2Ftasks%2Fabc&failure_to=https%3A%2F%2Fui.example.org%2Flogin%3Fnext%3D%252Ftasks%252Fabc&callback=https%3A%2F%2Fapi.example.org%2Fapi%2Fv1%2Fauth%2Fcallback",
    );
  });
});

describe("safeNext", () => {
  it("keeps a plain path", () => {
    expect(safeNext("/tasks/abc?x=1")).toBe("/tasks/abc?x=1");
  });

  it.each([
    "",
    null,
    undefined,
    "//evil",
    "/\\evil",
    "https://evil",
    "/a\nb",
    "/login",
    "/login?next=/",
  ])("refuses %j", (value) => {
    expect(safeNext(value)).toBe("/");
  });
});

describe("signInPath", () => {
  it("carries the next path, encoded", () => {
    expect(signInPath("/runs/1?tab=a&b")).toBe(
      "/login?next=%2Fruns%2F1%3Ftab%3Da%26b",
    );
  });
});

describe("localLoginResult", () => {
  it.each([
    [204, "ok"],
    [401, "invalid"],
    [429, "rate_limited"],
    [500, "failed"],
    [503, "failed"],
  ] as const)("maps %i to %s", (status, result) => {
    expect(localLoginResult(status)).toBe(result);
  });
});
