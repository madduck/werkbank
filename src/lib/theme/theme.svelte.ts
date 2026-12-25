import type { MessageKey } from "#lib/i18n/en";

const KEY = "werkbank-theme";

export const THEMES = [
  { id: "dark", labelKey: "theme.dark" },
  { id: "light", labelKey: "theme.light" },
  { id: "midnight", labelKey: "theme.midnight" },
] as const satisfies readonly { id: string; labelKey: MessageKey }[];

export type ThemeId = (typeof THEMES)[number]["id"];

class ThemeState {
  current = $state<ThemeId>("dark");

  constructor() {
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(KEY) as ThemeId | null;
      if (saved && THEMES.some((t) => t.id === saved)) this.current = saved;
    }
  }

  set(id: ThemeId) {
    this.current = id;
    document.documentElement.dataset.theme = id;
    localStorage.setItem(KEY, id);
  }
}

export const theme = new ThemeState();
