import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "#lib/api/types";

const api = vi.hoisted(() => ({
  getPreferences: vi.fn(),
  saveLocale: vi.fn(),
  savePreferences: vi.fn(),
}));
vi.mock("#lib/api/endpoints", () => api);

const OWNER = "werkbank-settings-user";
let storage: Map<string, string>;

/** Loads the modules afresh, as a page load does, with `saved` in localStorage. */
async function openPage(saved: Record<string, string> = {}) {
  vi.resetModules();
  storage = new Map(Object.entries(saved));
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  vi.stubGlobal("document", { documentElement: { dataset: {} } });
  const settings = await import("./synced-settings");
  const { i18n } = await import("#lib/i18n/i18n.svelte");
  const { theme } = await import("#lib/theme/theme.svelte");
  const { toastSettings, toasts } = await import("#lib/toast.svelte");
  const { startableNav } = await import("#lib/nav/startable-nav.svelte");
  const shown = () => [i18n.override, theme.current, toastSettings.seconds];
  return { ...settings, shown, toasts, startableNav };
}

const me = (locale: string | null = null): CurrentUser => ({
  id: "u1",
  display_name: "Jane",
  email: null,
  groups: [],
  is_admin: false,
  has_local_password: false,
  locale,
});

const CACHED = {
  "werkbank-locale": "de",
  "werkbank-theme": "light",
  "werkbank-toast-seconds": "10",
};

beforeEach(() => {
  vi.resetAllMocks();
  api.getPreferences.mockResolvedValue({});
  api.saveLocale.mockResolvedValue(undefined);
  api.savePreferences.mockResolvedValue({});
});

describe("loadSettings", () => {
  it("prefers the engine's settings to the cached ones", async () => {
    api.getPreferences.mockResolvedValue({
      theme: "midnight",
      toastSeconds: 20,
    });
    const page = await openPage(CACHED);
    await page.loadSettings(me("en"));
    expect(page.shown()).toEqual(["en", "midnight", 20]);
    expect(storage.get(OWNER)).toBe("u1");
    expect(api.saveLocale).not.toHaveBeenCalled();
    expect(api.savePreferences).not.toHaveBeenCalled();
  });

  it("stores choices made before sign-in where the user has none", async () => {
    api.getPreferences.mockResolvedValue({ theme: "midnight" });
    const page = await openPage(CACHED);
    await page.loadSettings(me());
    expect(page.shown()).toEqual(["de", "midnight", 10]);
    expect(api.saveLocale).toHaveBeenCalledWith("de");
    expect(api.savePreferences).toHaveBeenCalledWith({ toastSeconds: 10 });
  });

  it("stores nothing when nobody has chosen anything", async () => {
    const page = await openPage();
    await page.loadSettings(me());
    expect(page.shown()).toEqual([null, "dark", 5]);
    expect(api.saveLocale).not.toHaveBeenCalled();
    expect(api.savePreferences).not.toHaveBeenCalled();
  });

  it.each(["u1", "someone-else"])(
    "drops cached choices of %s that the engine does not have",
    async (owner) => {
      const page = await openPage({ ...CACHED, [OWNER]: owner });
      await page.loadSettings(me());
      expect(page.shown()).toEqual([null, "dark", 5]);
      expect(api.saveLocale).not.toHaveBeenCalled();
      expect(api.savePreferences).not.toHaveBeenCalled();
    },
  );

  it("ignores values it does not know, without overwriting them", async () => {
    api.getPreferences.mockResolvedValue({ theme: "neon", toastSeconds: "5" });
    const page = await openPage(CACHED);
    await page.loadSettings(me("fr"));
    expect(page.shown()).toEqual([null, "dark", 5]);
    expect(api.saveLocale).not.toHaveBeenCalled();
    expect(api.savePreferences).not.toHaveBeenCalled();
  });

  it("keeps the cached settings when the engine does not answer", async () => {
    api.getPreferences.mockRejectedValue(new Error("offline"));
    const page = await openPage(CACHED);
    await page.loadSettings(me("en"));
    expect(page.shown()).toEqual(["de", "light", 10]);
    expect(storage.has(OWNER)).toBe(false);
  });
});

describe("choosing a setting", () => {
  it("saves it to the account once signed in", async () => {
    const page = await openPage();
    await page.chooseTheme("light");
    expect(api.savePreferences).not.toHaveBeenCalled();

    await page.loadSettings(me());
    api.savePreferences.mockClear();
    await page.chooseTheme("midnight");
    await page.chooseToastSeconds(3);
    await page.chooseLocale(null);
    expect(api.savePreferences.mock.calls).toEqual([
      [{ theme: "midnight" }],
      [{ toastSeconds: 3 }],
    ]);
    expect(api.saveLocale).toHaveBeenCalledWith(null);
  });

  it("saves the choice of processes to start to the account", async () => {
    const page = await openPage();
    await page.loadSettings(me());
    api.savePreferences.mockClear();
    await page.chooseStartableNav(true);
    expect(api.savePreferences).toHaveBeenCalledWith({ startableNav: true });
    expect(page.startableNav.show).toBe(true);
  });

  it("reads the choice of processes to start from the account", async () => {
    api.getPreferences.mockResolvedValue({ startableNav: true });
    const page = await openPage();
    await page.loadSettings(me());
    expect(page.startableNav.show).toBe(true);
  });

  it("says so when saving fails", async () => {
    const page = await openPage();
    await page.loadSettings(me());
    api.savePreferences.mockRejectedValue(new Error("offline"));
    await page.chooseTheme("light");
    expect(page.shown()[1]).toBe("light");
    expect(page.toasts.map((toast) => toast.kind)).toEqual(["error"]);
  });
});

it("forgets the cached settings on sign-out", async () => {
  const page = await openPage({ ...CACHED, [OWNER]: "u1", other: "kept" });
  page.forgetSettings();
  expect([...storage.keys()]).toEqual(["other"]);
});
