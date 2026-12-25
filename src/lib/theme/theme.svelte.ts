import type { MessageKey } from "#lib/i18n/en";

export const THEME_KEY = "werkbank-theme";

/** `system` shows dark or light, whichever the operating system prefers. */
export const THEMES = [
  { id: "system", labelKey: "theme.system" },
  { id: "dark", labelKey: "theme.dark" },
  { id: "light", labelKey: "theme.light" },
  { id: "midnight", labelKey: "theme.midnight" },
] as const satisfies readonly { id: string; labelKey: MessageKey }[];

export type ThemeId = (typeof THEMES)[number]["id"];
const DEFAULT_THEME: ThemeId = "dark";

const DARK_QUERY = "(prefers-color-scheme: dark)";

class ThemeState {
  current = $state<ThemeId>(DEFAULT_THEME);
  #dark = typeof matchMedia === "function" ? matchMedia(DARK_QUERY) : null;

  constructor() {
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(THEME_KEY) as ThemeId | null;
      if (saved && THEMES.some((t) => t.id === saved)) this.current = saved;
    }
    this.#dark?.addEventListener("change", () => this.#apply());
  }

  /** Chooses a theme, or null for the default. */
  set(id: ThemeId | null) {
    this.current = id ?? DEFAULT_THEME;
    this.#apply();
    if (id === null) localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, id);
  }

  #apply() {
    document.documentElement.dataset.theme =
      this.current === "system"
        ? this.#dark?.matches
          ? "dark"
          : "light"
        : this.current;
  }
}

export const theme = new ThemeState();
