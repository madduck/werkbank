import type { MessageKey } from "#lib/i18n/en";
import { t } from "#lib/i18n/i18n.svelte";

/** What the tab's update socket is doing, as the header shows it. */
export type ConnectionState = "connecting" | "connected" | "disconnected";

const LABELS: Record<ConnectionState, MessageKey> = {
  connecting: "connection.connecting",
  connected: "connection.connected",
  disconnected: "connection.disconnected",
};

/** The visible word for a state. The word, not the colour, tells the state apart. */
export function connectionLabel(state: ConnectionState): string {
  return t(LABELS[state]);
}
