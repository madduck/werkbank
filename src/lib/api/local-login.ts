import { API_ORIGIN } from "#lib/config";
import {
  API_PATH,
  REQUEST_HEADER,
  SESSION_HEADER,
  type FetchLike,
} from "./client";

export type LocalLoginResult = "ok" | "invalid" | "rate_limited" | "failed";

/**
 * Maps the engine's answer to a message category. Wrong passwords and unknown users both return
 * 401, so the UI cannot reveal which usernames exist. Other statuses are shown as a generic failure.
 */
export function localLoginResult(status: number): LocalLoginResult {
  if (status === 204) return "ok";
  if (status === 401) return "invalid";
  if (status === 429) return "rate_limited";
  return "failed";
}

/**
 * Posts the local credentials. The engine sets the session cookies on 204. This does not go
 * through the client's refresh-on-401 path, because a wrong password must not trigger a refresh.
 * The password is sent once and is not stored by the UI.
 */
export async function localLogin(
  username: string,
  password: string,
  fetchImpl: FetchLike = (input, init) => fetch(input, init),
  origin = API_ORIGIN,
): Promise<LocalLoginResult> {
  try {
    const res = await fetchImpl(`${origin}${API_PATH}/auth/local/login`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        [REQUEST_HEADER]: "1",
        [SESSION_HEADER]: "cookie",
      },
      body: JSON.stringify({ username, password }),
    });
    return localLoginResult(res.status);
  } catch {
    return "failed";
  }
}
