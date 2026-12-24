import type { ConnectionState } from "./connection";

/** The tab's socket state, written by socket.ts and read by the layout. */
export const connection = $state<{ state: ConnectionState }>({
  state: "disconnected",
});
