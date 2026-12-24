const KEY = "werkbank-theme";

export const THEMES = [
  { id: "dark", label: "Dark gray" },
  { id: "light", label: "Black on white" },
  { id: "midnight", label: "White on black" },
] as const;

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
