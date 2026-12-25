import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getSignInMethods = vi.hoisted(() => vi.fn());
vi.mock("./api/endpoints", () => ({ getSignInMethods }));

type Loader = typeof import("./password-minimum.svelte");
let loader: Loader;

beforeEach(async () => {
  // The loader caches its request at module level, so each test needs a fresh module.
  vi.resetModules();
  loader = await import("./password-minimum.svelte");
});

afterEach(() => {
  getSignInMethods.mockReset();
});

describe("loadPasswordMinimum", () => {
  it("stores the engine value and fetches it once", async () => {
    getSignInMethods.mockResolvedValue({
      oidc: true,
      local: true,
      password_min_length: 14,
    });
    await loader.loadPasswordMinimum();
    await loader.loadPasswordMinimum();
    expect(loader.passwordPolicy).toEqual({ minLength: 14, local: true });
    expect(getSignInMethods).toHaveBeenCalledTimes(1);
  });

  it("leaves the minimum unloaded on failure and tries again later", async () => {
    getSignInMethods.mockRejectedValueOnce(new Error("offline"));
    await loader.loadPasswordMinimum();
    expect(loader.passwordPolicy.minLength).toBeNull();

    getSignInMethods.mockResolvedValueOnce({
      oidc: true,
      local: true,
      password_min_length: 12,
    });
    await loader.loadPasswordMinimum();
    expect(loader.passwordPolicy.minLength).toBe(12);
    expect(getSignInMethods).toHaveBeenCalledTimes(2);
  });
});
