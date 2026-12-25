import type { MessageKey } from "#lib/i18n/en";
import { t } from "#lib/i18n/i18n.svelte";

/** What the tab's update socket is doing, as the header shows it. */
export type ConnectionState = "connecting" | "connected" | "disconnected";

const LABELS: Record<ConnectionState, MessageKey> = {
  connecting: "connection.connecting",
  connected: "connection.connected",
  disconnected: "connection.disconnected",
};

const TOOLTIPS: Record<ConnectionState, MessageKey> = {
  connecting: "connection.tooltip.connecting",
  connected: "connection.tooltip.connected",
  disconnected: "connection.tooltip.disconnected",
};

/** The visible word for a state. The word, not the colour, tells the state apart. */
export function connectionLabel(state: ConnectionState): string {
  return t(LABELS[state]);
}

/** The longer description that the logo shows on hover. */
export function connectionTooltip(state: ConnectionState): string {
  return t(TOOLTIPS[state]);
}
