import { t } from "#lib/i18n/i18n.svelte";
import type { ProblemDetails } from "./types";
import {
  browserLock,
  markRefreshed,
  refreshedRecently,
  REFRESH_LOCK,
  type Lock,
} from "./tab-sync";

export const API_PATH = "/api/v1";
export const REQUEST_HEADER = "X-Prozesswerk-Request";
export const SESSION_HEADER = "X-Prozesswerk-Session";

/**
 * A non-2xx response from the engine. `problem` is the slug from the problem type URL, or null.
 * The engine sends `about:blank` for almost every error, which carries no slug.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly problem: string | null,
    readonly fields: Record<string, string> | null,
    message: string,
    /** The whole problem, for members that only some problems have. */
    readonly details: ProblemDetails = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** The session is gone and cannot be refreshed. The caller should send the user to sign in. */
export class AuthRequiredError extends Error {
  constructor() {
    super("Sign-in required");
    this.name = "AuthRequiredError";
  }
}

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Sent as JSON, unless `contentType` is set. */
  body?: unknown;
  /** The media type of a string `body`, which is then sent unchanged. */
  contentType?: string;
  /** Required by the engine on submissions. Retries of the same request must reuse it. */
  idempotencyKey?: string;
}

export interface ClientOptions {
  fetchImpl?: FetchLike;
  /** Engine origin for sibling deployments. Empty means same origin (the default). */
  origin?: string;
  /** Serialises refreshes across tabs. Defaults to the Web Locks API where available. */
  lock?: Lock;
  /** True if another tab refreshed moments ago, so this one need not. */
  refreshedRecently?: () => boolean;
  markRefreshed?: () => void;
}

/**
 * Talks to the engine with the browser's cookies. Cookies are sent with `credentials: 'include'`,
 * which works for same-origin and for same-site cross-origin requests.
 *
 * The access cookie lasts five minutes. An expired one is refreshed once and the request retried.
 * Concurrent 401s in one tab share one refresh. Across tabs, refreshes are serialised by a lock,
 * and a tab skips the refresh if another tab completed one moments ago.
 */
export function createClient(options: ClientOptions = {}) {
  const fetchImpl: FetchLike =
    options.fetchImpl ?? ((input, init) => fetch(input, init));
  const origin = options.origin ?? "";
  const lock = options.lock ?? browserLock;
  const recently = options.refreshedRecently ?? refreshedRecently;
  const mark = options.markRefreshed ?? markRefreshed;
  let refreshing: Promise<boolean> | null = null;

  function send(path: string, opts: RequestOptions): Promise<Response> {
    const method = opts.method ?? "GET";
    const headers = new Headers({ Accept: "application/json" });
    if (method !== "GET") headers.set(REQUEST_HEADER, "1");
    if (opts.body !== undefined)
      headers.set("Content-Type", opts.contentType ?? "application/json");
    if (opts.idempotencyKey)
      headers.set("Idempotency-Key", opts.idempotencyKey);
    return fetchImpl(`${origin}${API_PATH}${path}`, {
      method,
      headers,
      credentials: "include",
      body:
        opts.body === undefined
          ? undefined
          : opts.contentType
            ? String(opts.body)
            : JSON.stringify(opts.body),
    });
  }

  function refresh(): Promise<boolean> {
    if (!refreshing) {
      refreshing = lock(REFRESH_LOCK, async () => {
        if (recent()) return true;
        const res = await fetchImpl(`${origin}${API_PATH}/auth/refresh`, {
          method: "POST",
          headers: { [REQUEST_HEADER]: "1", [SESSION_HEADER]: "cookie" },
          credentials: "include",
        });
        const ok = res.status === 204;
        if (ok) mark();
        return ok;
      })
        .catch(() => false)
        .finally(() => {
          refreshing = null;
        });
    }
    return refreshing;
  }

  function recent(): boolean {
    return recentlyRefreshedSafe(recently);
  }

  /** Sends a request, refreshing the session once on 401, and returns a successful response. */
  async function succeed(
    path: string,
    opts: RequestOptions,
  ): Promise<Response> {
    let res = await send(path, opts);
    if (res.status === 401) {
      if (!(await refresh())) throw new AuthRequiredError();
      res = await send(path, opts);
      if (res.status === 401) throw new AuthRequiredError();
    }
    if (!res.ok) throw await toApiError(res);
    return res;
  }

  async function request<T>(
    path: string,
    opts: RequestOptions = {},
  ): Promise<T> {
    const res = await succeed(path, opts);
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  /** A file, such as a bundle ZIP. The caller decides what to do with the bytes. */
  async function download(path: string): Promise<Blob> {
    return (await succeed(path, {})).blob();
  }

  /** Plain text, such as XML. Never render it as HTML. */
  async function text(path: string): Promise<string> {
    return (await succeed(path, {})).text();
  }

  return { request, download, text };
}

function recentlyRefreshedSafe(check: () => boolean): boolean {
  try {
    return check();
  } catch {
    return false;
  }
}

async function toApiError(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => null)) as ProblemDetails | null;
  const type = typeof body?.type === "string" ? body.type : "";
  const problem =
    type && type !== "about:blank" ? (type.split("/").pop() ?? null) : null;
  const fields =
    body?.fields && typeof body.fields === "object"
      ? (body.fields as Record<string, string>)
      : null;
  const message =
    typeof body?.title === "string"
      ? body.title
      : t("error.requestFailed", { status: res.status });
  return new ApiError(res.status, problem, fields, message, body ?? {});
}
