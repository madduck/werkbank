const KEY = "werkbank-side-panel";

/** `hover` shows the panel only while the pointer or focus is on it. `pinned` keeps it open beside the page on wide screens. */
export const SIDE_PANEL_MODES = ["hover", "pinned"] as const;

export type SidePanelMode = (typeof SIDE_PANEL_MODES)[number];

class SidePanelSettings {
  mode = $state<SidePanelMode>("hover");

  constructor() {
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(KEY) as SidePanelMode | null;
      if (saved && SIDE_PANEL_MODES.includes(saved)) this.mode = saved;
    }
  }

  set(mode: SidePanelMode) {
    this.mode = mode;
    localStorage.setItem(KEY, mode);
  }
}

/** The side panel mode. Saved in this browser. */
export const sidePanel = new SidePanelSettings();
