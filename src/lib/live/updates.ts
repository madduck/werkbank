import { API_PATH } from '#lib/api/client';
import type { RunNotice } from '#lib/api/types';

/**
 * The pure core of the live-update socket (ADR-0072). It has no browser calls, so it runs under
 * vitest. The browser wrapper lives in socket.ts.
 */

/** Pages that list all runs poll this often, because notices cover only runs the caller joins. */
export const FALLBACK_POLL_MS = 60_000;

export const RECONNECT_MAX_MS = 30_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The socket URL for an engine origin: `https` becomes `wss`, `http` becomes `ws`. */
export function socketUrl(origin: string): string {
  return `${origin.replace(/^http/, 'ws')}${API_PATH}/updates`;
}

/** Parses one message. Anything that is not a well-formed notice returns null. */
export function parseNotice(data: unknown): RunNotice | null {
  if (typeof data !== 'string') return null;
  let value: unknown;
  try {
    value = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { run_id, head_seq } = value as Record<string, unknown>;
  if (typeof run_id !== 'string' || !UUID.test(run_id)) return null;
  if (typeof head_seq !== 'number' || !Number.isSafeInteger(head_seq) || head_seq < 0) return null;
  return { run_id, head_seq };
}

/** Exponential backoff: 1 s, 2 s, 4 s and so on, capped at RECONNECT_MAX_MS. */
export function reconnectDelay(attempt: number): number {
  return Math.min(RECONNECT_MAX_MS, 1_000 * 2 ** attempt);
}

/**
 * What to do after the socket closes. 1012 means the server lost track of changes, so connect
 * again. Any other close, including 4401 (token expired) and 1006 (a refused handshake, which
 * browsers report as 1006), first checks the session, so an expired sign-in is noticed.
 */
export function closeAction(code: number): 'reconnect' | 'probe' {
  return code === 1012 ? 'reconnect' : 'probe';
}

export interface OpenRun {
  runId: string;
  headSeq: number;
}

/** Read a run again only when the notice is for it and is newer than what the page shows. */
export function shouldReadRun(notice: RunNotice, open: OpenRun | null): boolean {
  return open !== null && open.runId === notice.run_id && notice.head_seq > open.headSeq;
}

/**
 * Wraps an async task so that calls never overlap. A call made while the task runs is not
 * dropped: the task runs once more afterwards. Several calls during one run collapse into one.
 * The task must handle its own errors: a rejection is not caught here.
 */
export function coalesce(task: () => Promise<void>): () => void {
  let running: Promise<void> | null = null;
  let again = false;
  async function drain(): Promise<void> {
    try {
      do {
        again = false;
        await task();
      } while (again);
    } finally {
      running = null;
    }
  }
  return () => {
    if (running) again = true;
    else running = drain();
  };
}
