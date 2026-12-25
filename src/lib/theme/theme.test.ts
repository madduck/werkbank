import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

describe("theme system", () => {
  it("shows the operating system's choice and follows its changes", async () => {
    let dark = false;
    const listeners: (() => void)[] = [];
    vi.stubGlobal("matchMedia", () => ({
      get matches() {
        return dark;
      },
      addEventListener: (_: string, fn: () => void) => listeners.push(fn),
    }));
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
    vi.stubGlobal("document", {
      documentElement: { dataset: {} as Record<string, string> },
    });
    const { theme } = await import("./theme.svelte");

    theme.set("system");
    expect(document.documentElement.dataset.theme).toBe("light");

    dark = true;
    listeners.forEach((fn) => fn());
    expect(document.documentElement.dataset.theme).toBe("dark");

    theme.set("midnight");
    expect(document.documentElement.dataset.theme).toBe("midnight");
  });
});
