import { describe, expect, it } from "vitest";
import {
  ApiError,
  AuthRequiredError,
  createClient,
  type FetchLike,
  type ClientOptions,
} from "./client";

const json = (status: number, body: unknown, type = "application/json") =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": type },
  });
const empty = (status: number) => new Response(null, { status });

/** Replays scripted responses and records each request. */
function scripted(responses: Array<() => Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl: FetchLike = async (url, init = {}) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (!next) throw new Error(`unexpected request to ${url}`);
    return next();
  };
  return { fetchImpl, calls };
}

/** A lock that runs callers one after another, as navigator.locks does. */
function serialLock() {
  let tail: Promise<unknown> = Promise.resolve();
  const names: string[] = [];
  const lock: ClientOptions["lock"] = (name, fn) => {
    names.push(name);
    const run = tail.then(fn, fn);
    tail = run.catch(() => undefined);
    return run;
  };
  return { lock: lock!, names };
}

const header = (init: RequestInit, name: string) =>
  new Headers(init.headers).get(name);
const noRecent = {
  refreshedRecently: () => false,
  markRefreshed: () => undefined,
};

describe("engine client", () => {
  it("marks state changes with the request header and sends the idempotency key", async () => {
    const { fetchImpl, calls } = scripted([() => json(200, { id: "run" })]);
    await createClient({ fetchImpl }).request("/tasks/1/submissions", {
      method: "POST",
      body: { head_seq: 1, data: {} },
      idempotencyKey: "key-1",
    });
    expect(calls[0].url).toBe("/api/v1/tasks/1/submissions");
    expect(header(calls[0].init, "X-Prozesswerk-Request")).toBe("1");
    expect(header(calls[0].init, "Idempotency-Key")).toBe("key-1");
    expect(calls[0].init.credentials).toBe("include");
  });

  it("calls the configured engine origin in sibling mode", async () => {
    const { fetchImpl, calls } = scripted([
      () => json(200, { items: [], next_cursor: null }),
    ]);
    await createClient({
      fetchImpl,
      origin: "https://api.example.org",
    }).request("/tasks");
    expect(calls[0].url).toBe("https://api.example.org/api/v1/tasks");
    expect(calls[0].init.credentials).toBe("include");
  });

  it("does not send the state-change header on reads", async () => {
    const { fetchImpl, calls } = scripted([
      () => json(200, { items: [], next_cursor: null }),
    ]);
    await createClient({ fetchImpl }).request("/tasks");
    expect(header(calls[0].init, "X-Prozesswerk-Request")).toBeNull();
  });

  it("refreshes once after a 401 and retries with the same idempotency key", async () => {
    const { fetchImpl, calls } = scripted([
      () => empty(401),
      () => empty(204),
      () => json(200, { id: "run" }),
    ]);
    await createClient({ fetchImpl, ...noRecent }).request(
      "/tasks/1/submissions",
      {
        method: "POST",
        body: {},
        idempotencyKey: "key-2",
      },
    );
    expect(calls).toHaveLength(3);
    expect(calls[1].url).toBe("/api/v1/auth/refresh");
    expect(header(calls[1].init, "X-Prozesswerk-Request")).toBe("1");
    expect(header(calls[1].init, "X-Prozesswerk-Session")).toBe("cookie");
    expect(calls[1].init.body).toBeUndefined();
    expect(header(calls[2].init, "Idempotency-Key")).toBe("key-2");
  });

  it("asks for sign-in when the refresh fails", async () => {
    const { fetchImpl, calls } = scripted([() => empty(401), () => empty(401)]);
    await expect(
      createClient({ fetchImpl, ...noRecent }).request("/auth/me"),
    ).rejects.toBeInstanceOf(AuthRequiredError);
    expect(calls).toHaveLength(2);
  });

  it("shares one refresh between concurrent 401s in a tab", async () => {
    const { fetchImpl, calls } = scripted([
      () => empty(401),
      () => empty(401),
      () => empty(204),
      () => json(200, { a: 1 }),
      () => json(200, { b: 2 }),
    ]);
    const client = createClient({ fetchImpl, ...noRecent });
    await Promise.all([client.request("/a"), client.request("/b")]);
    expect(calls.filter((c) => c.url.endsWith("/auth/refresh"))).toHaveLength(
      1,
    );
  });

  it("serialises refreshes through the lock and records success", async () => {
    const { fetchImpl, calls } = scripted([
      () => empty(401),
      () => empty(204),
      () => json(200, { a: 1 }),
    ]);
    const { lock, names } = serialLock();
    let marked = 0;
    await createClient({
      fetchImpl,
      lock,
      refreshedRecently: () => false,
      markRefreshed: () => marked++,
    }).request("/a");
    expect(names).toEqual(["werkbank-refresh"]);
    expect(calls.map((c) => c.url.split("/").pop())).toEqual([
      "a",
      "refresh",
      "a",
    ]);
    expect(marked).toBe(1);
  });

  it("skips the refresh when another tab refreshed moments ago", async () => {
    const { fetchImpl, calls } = scripted([
      () => empty(401),
      () => json(200, { a: 1 }),
    ]);
    await createClient({ fetchImpl, refreshedRecently: () => true }).request(
      "/a",
    );
    expect(calls.map((c) => c.url.split("/").pop())).toEqual(["a", "a"]);
  });

  it("does not mark a failed refresh as recent", async () => {
    const { fetchImpl } = scripted([() => empty(401), () => empty(401)]);
    let marked = 0;
    await expect(
      createClient({
        fetchImpl,
        refreshedRecently: () => false,
        markRefreshed: () => marked++,
      }).request("/a"),
    ).rejects.toBeInstanceOf(AuthRequiredError);
    expect(marked).toBe(0);
  });

  it("turns problem details into field errors and ignores the about:blank type", async () => {
    const { fetchImpl } = scripted([
      () =>
        json(
          422,
          {
            type: "about:blank",
            title: "Unprocessable Entity",
            status: 422,
            fields: { amount: "type" },
          },
          "application/problem+json",
        ),
    ]);
    const error = await createClient({ fetchImpl })
      .request("/tasks/1/submissions", { method: "POST", body: {} })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      problem: null,
      fields: { amount: "type" },
    });
  });

  it("reads a slug from a real problem type URL", async () => {
    const { fetchImpl } = scripted([
      () =>
        json(
          409,
          {
            type: "https://prozesswerk.example/problems/stale_revision",
            title: "Conflict",
          },
          "application/problem+json",
        ),
    ]);
    const error = await createClient({ fetchImpl })
      .request("/tasks/1/submissions", { method: "POST", body: {} })
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 409, problem: "stale_revision" });
  });
});
