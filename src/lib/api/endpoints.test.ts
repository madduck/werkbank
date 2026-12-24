import { afterEach, describe, expect, it, vi } from "vitest";
import {
  archiveRun,
  cancelRun,
  deployDefinition,
  listRunTasks,
  listRuns,
  listWaitingInRun,
  listStartable,
  listWebhookBindings,
  reactivateUser,
  renameRun,
  setDisplayName,
  validateDefinition,
} from "./endpoints";

/** Records each request the client sends, through the global fetch that the client uses. */
function stubFetch(status: number, body: string | null = null) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    return new Response(body, { status });
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("reactivateUser", () => {
  it("posts with no body, the state-change header and the idempotency key", async () => {
    const calls = stubFetch(204);
    expect(await reactivateUser("0b1f", "key-1")).toBeUndefined();
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("/api/v1/users/0b1f/reactivate");
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].init.body).toBeUndefined();
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get("X-Prozesswerk-Request")).toBe("1");
    expect(headers.get("Idempotency-Key")).toBe("key-1");
    expect(headers.get("Content-Type")).toBeNull();
  });
});

describe("listWaitingInRun", () => {
  it("filters the caller’s waiting tasks by run", async () => {
    const calls = stubFetch(200, '{"items":[],"next_cursor":null}');
    await listWaitingInRun("0b1f");
    expect(calls[0].url).toBe("/api/v1/tasks?limit=50&run=0b1f");
  });
});

describe("renameRun", () => {
  it("posts the new name as JSON, with the state-change headers", async () => {
    const calls = stubFetch(200, "{}");
    await renameRun("0b1f", { name: "Q1 budget" }, "key-5");
    expect(calls[0].url).toBe("/api/v1/runs/0b1f/name");
    expect(calls[0].init.method).toBe("POST");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      name: "Q1 budget",
    });
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get("X-Prozesswerk-Request")).toBe("1");
    expect(headers.get("Idempotency-Key")).toBe("key-5");
  });
});

describe("cancelRun", () => {
  it("posts the reason as JSON, with the state-change headers", async () => {
    const calls = stubFetch(200, "{}");
    await cancelRun("0b1f", { reason: "Started by mistake" }, "key-4");
    expect(calls[0].url).toBe("/api/v1/runs/0b1f/cancel");
    expect(calls[0].init.method).toBe("POST");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      reason: "Started by mistake",
    });
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get("X-Prozesswerk-Request")).toBe("1");
    expect(headers.get("Idempotency-Key")).toBe("key-4");
    expect(headers.get("Content-Type")).toBe("application/json");
  });
});

describe("archiveRun", () => {
  it("posts with no body, the state-change header and the idempotency key", async () => {
    const calls = stubFetch(200, "{}");
    await archiveRun("0b1f", "key-5");
    expect(calls[0].url).toBe("/api/v1/runs/0b1f/archive");
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].init.body).toBeUndefined();
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get("X-Prozesswerk-Request")).toBe("1");
    expect(headers.get("Idempotency-Key")).toBe("key-5");
    expect(headers.get("Content-Type")).toBeNull();
  });
});

describe("listRuns", () => {
  it("asks for the default list, which leaves archived runs out", async () => {
    const calls = stubFetch(200, '{"items":[],"next_cursor":null}');
    await listRuns();
    expect(calls[0].url).toBe("/api/v1/runs?limit=50");
  });

  it("asks for archived runs only when asked", async () => {
    const calls = stubFetch(200, '{"items":[],"next_cursor":null}');
    await listRuns(true);
    expect(calls[0].url).toBe("/api/v1/runs?limit=50&archived=true");
  });
});

describe("listStartable", () => {
  it("asks only for processes the caller may start, page by page", async () => {
    const calls = stubFetch(200, '{"items":[],"next_cursor":null}');
    await listStartable();
    expect(calls[0].url).toBe("/api/v1/definitions?limit=50&startable=true");
    const next = stubFetch(200, '{"items":[],"next_cursor":null}');
    await listStartable("c1");
    expect(next[0].url).toBe(
      "/api/v1/definitions?limit=50&startable=true&cursor=c1",
    );
  });
});

describe("setDisplayName", () => {
  it("posts the name as typed, as JSON, with the state-change headers", async () => {
    const calls = stubFetch(204);
    expect(await setDisplayName("0b1f", " Jane ", "key-2")).toBeUndefined();
    expect(calls[0].url).toBe("/api/v1/users/0b1f/display-name");
    expect(calls[0].init.method).toBe("POST");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      display_name: " Jane ",
    });
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get("X-Prozesswerk-Request")).toBe("1");
    expect(headers.get("Idempotency-Key")).toBe("key-2");
    expect(headers.get("Content-Type")).toBe("application/json");
  });
});

describe("listRunTasks", () => {
  it("asks for the first page with no cursor", async () => {
    const calls = stubFetch(200, '{"items":[],"next_cursor":null}');
    await listRunTasks("0b1f");
    expect(calls[0].url).toBe("/api/v1/runs/0b1f/tasks?limit=50");
  });

  it("sends the cursor back encoded, exactly as the engine gave it", async () => {
    const calls = stubFetch(200, '{"items":[],"next_cursor":null}');
    await listRunTasks("0b1f", "k2:7+Vd/x==");
    expect(calls[0].url).toBe(
      "/api/v1/runs/0b1f/tasks?limit=50&cursor=k2%3A7%2BVd%2Fx%3D%3D",
    );
  });
});

describe("listWebhookBindings", () => {
  it("sends a process/name cursor encoded, so the slash survives the query string", async () => {
    const calls = stubFetch(200, '{"items":[],"next_cursor":null}');
    await listWebhookBindings("billing/invoice paid");
    expect(calls[0].url).toBe(
      "/api/v1/webhook-bindings?limit=50&cursor=billing%2Finvoice%20paid",
    );
  });
});

describe("definition uploads", () => {
  it("deploys the XML unchanged, from its base version", async () => {
    const calls = stubFetch(200, "{}");
    await deployDefinition("<definitions/>", "0b1f", "key-9");
    expect(calls[0].url).toBe("/api/v1/definitions?base=0b1f");
    expect(calls[0].init.body).toBe("<definitions/>");
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get("Content-Type")).toBe("application/bpmn+xml");
    expect(headers.get("Idempotency-Key")).toBe("key-9");
    expect(headers.get("X-Prozesswerk-Request")).toBe("1");
  });

  it("reports the step that the engine names", async () => {
    stubFetch(
      422,
      '{"type":"https://prozesswerk.example/problems/actor_count","element_id":"draft"}',
    );
    await expect(
      validateDefinition("<definitions/>", "none"),
    ).rejects.toMatchObject({
      problem: "actor_count",
      details: { element_id: "draft" },
    });
  });
});
