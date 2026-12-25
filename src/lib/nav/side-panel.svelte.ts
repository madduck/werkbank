const KEY = "werkbank-side-panel-mode";

/**
 * `collapsed` shows icons only. `hover` is collapsed too, but expands over the page while the pointer or focus is on the panel. `expanded` shows labels and takes the width permanently. Narrow screens always overlay the page, whatever the mode.
 */
export const SIDE_PANEL_MODES = ["collapsed", "hover", "expanded"] as const;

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
