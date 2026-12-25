import type { MessageKey } from "#lib/i18n/en";

const KEY = "werkbank-theme";

/** `system` shows dark or light, whichever the operating system prefers. */
export const THEMES = [
  { id: "system", labelKey: "theme.system" },
  { id: "dark", labelKey: "theme.dark" },
  { id: "light", labelKey: "theme.light" },
  { id: "midnight", labelKey: "theme.midnight" },
] as const satisfies readonly { id: string; labelKey: MessageKey }[];

export type ThemeId = (typeof THEMES)[number]["id"];

const DARK_QUERY = "(prefers-color-scheme: dark)";

class ThemeState {
  current = $state<ThemeId>("dark");
  #dark = typeof matchMedia === "function" ? matchMedia(DARK_QUERY) : null;

  constructor() {
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(KEY) as ThemeId | null;
      if (saved && THEMES.some((t) => t.id === saved)) this.current = saved;
    }
    this.#dark?.addEventListener("change", () => this.#apply());
  }

  set(id: ThemeId) {
    this.current = id;
    this.#apply();
    localStorage.setItem(KEY, id);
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
