import type { MessageKey } from "#lib/i18n/en";

const KEY = "werkbank-side-panel";

/** `hover` shows the panel only while the pointer or focus is on it. `pinned` keeps it open beside the page on wide screens. */
export const SIDE_PANEL_MODES = [
  { id: "hover", labelKey: "settings.sidePanelHover" },
  { id: "pinned", labelKey: "settings.sidePanelPinned" },
] as const satisfies readonly { id: string; labelKey: MessageKey }[];

export type SidePanelMode = (typeof SIDE_PANEL_MODES)[number]["id"];

class SidePanelSettings {
  mode = $state<SidePanelMode>("hover");

  constructor() {
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(KEY) as SidePanelMode | null;
      if (saved && SIDE_PANEL_MODES.some((m) => m.id === saved))
        this.mode = saved;
    }
  }

  set(mode: SidePanelMode) {
    this.mode = mode;
    localStorage.setItem(KEY, mode);
  }
}

/** The side panel mode. Saved in this browser. */
export const sidePanel = new SidePanelSettings();
