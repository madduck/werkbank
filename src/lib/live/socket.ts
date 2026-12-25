import { redirectToLogin } from "#lib/api/auth";
import { AuthRequiredError } from "#lib/api/client";
import { getMe } from "#lib/api/endpoints";
import { API_ORIGIN } from "#lib/config";
import type { RunNotice } from "#lib/api/types";
import { t } from "#lib/i18n/i18n.svelte";
import { dismissToast, showToast, toasts } from "#lib/toast.svelte";
import { connection } from "./connection.svelte";
import { closeAction, parseNotice, reconnectDelay, socketUrl } from "./updates";

/**
 * The browser side of the update socket: one per tab, shared by every page through `subscribe`.
 * Notices are not stored, so `onConnect` means: read everything on screen again.
 * The engine sends a notice for each run the caller may see (ADR-0072, ADR-0091), so pages do not poll.
 */
export interface UpdateListener {
  onConnect: () => void;
  onNotice: (notice: RunNotice) => void;
}

const listeners = new Set<UpdateListener>();
let socket: WebSocket | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let attempt = 0;
let running = false;
/** The error toast shown while the socket is down. */
let lostToast: number | null = null;

export function subscribe(listener: UpdateListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Opens the tab's socket. Call once after sign-in; further calls do nothing. */
export function startUpdates(): void {
  if (running) return;
  running = true;
  connect();
}

/** Closes the socket and stops reconnecting, for sign-out. */
export function stopUpdates(): void {
  running = false;
  connection.state = "disconnected";
  if (timer !== null) clearTimeout(timer);
  timer = null;
  const ws = socket;
  socket = null;
  ws?.close(1000);
}

function connect(): void {
  connection.state = "connecting";
  const ws = new WebSocket(socketUrl(API_ORIGIN || window.location.origin));
  socket = ws;
  ws.onopen = () => {
    attempt = 0;
    connection.state = "connected";
    if (lostToast !== null) dismissToast(lostToast);
    lostToast = null;
    for (const listener of listeners) listener.onConnect();
  };
  ws.onmessage = (event) => {
    const notice = parseNotice(event.data);
    if (notice) for (const listener of listeners) listener.onNotice(notice);
  };
  ws.onclose = (event) => {
    if (socket !== ws) return;
    socket = null;
    connection.state = "disconnected";
    // One toast for the whole outage, even across failed retries. A user who closed it gets a new one.
    if (lostToast === null || !toasts.some((x) => x.id === lostToast))
      lostToast = showToast(t("connection.lost"), "error");
    reconnect(closeAction(event.code) === "probe");
  };
}

function reconnect(probe: boolean): void {
  const delay = reconnectDelay(attempt);
  attempt += 1;
  timer = setTimeout(async () => {
    timer = null;
    // A probe uses the normal request path, so an expired access token is refreshed first.
    if (probe) {
      try {
        await getMe();
      } catch (e) {
        if (e instanceof AuthRequiredError) {
          stopUpdates();
          redirectToLogin();
          return;
        }
      }
    }
    if (running) connect();
  }, delay);
}
