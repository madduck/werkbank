/** What the tab's update socket is doing, as the header shows it. */
export type ConnectionState = "connecting" | "connected" | "disconnected";

const LABELS: Record<ConnectionState, string> = {
  connecting: "Connecting",
  connected: "Connected",
  disconnected: "Disconnected",
};

/** The visible word for a state. The word, not the colour, tells the state apart. */
export function connectionLabel(state: ConnectionState): string {
  return LABELS[state];
}
