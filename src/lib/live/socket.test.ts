import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dismissToast, toasts } from "#lib/toast.svelte";
import { connection } from "./connection.svelte";
import { startUpdates, stopUpdates, subscribe } from "./socket";

const RUN = "0b6f2c1e-3d4a-4b5c-8d6e-7f8091a2b3c4";

/** A stand-in for the browser WebSocket: the test drives its events by hand. */
class FakeSocket {
  static instances: FakeSocket[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;

  constructor(readonly url: string) {
    FakeSocket.instances.push(this);
  }

  close(): void {
    // Nothing to do: the tests never wait for a real close.
  }
}

function listener() {
  return { onConnect: vi.fn(), onNotice: vi.fn() };
}

let unsubscribe: Array<() => void> = [];

beforeEach(() => {
  FakeSocket.instances = [];
  unsubscribe = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("window", {
    location: { origin: "https://werkbank.example.org" },
  });
});

afterEach(() => {
  for (const stop of unsubscribe) stop();
  stopUpdates();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("live socket dispatch", () => {
  it("passes each notice to every page on screen, whatever the caller is", () => {
    // The socket carries no role: an administrator's notice for any run reaches the same pages.
    const dashboard = listener();
    const adminRuns = listener();
    unsubscribe.push(subscribe(dashboard), subscribe(adminRuns));
    startUpdates();
    const ws = FakeSocket.instances[0];
    ws.onopen?.();
    ws.onmessage?.({ data: JSON.stringify({ run_id: RUN, head_seq: 3 }) });

    expect(dashboard.onNotice).toHaveBeenCalledWith({
      run_id: RUN,
      head_seq: 3,
    });
    expect(adminRuns.onNotice).toHaveBeenCalledWith({
      run_id: RUN,
      head_seq: 3,
    });
  });

  it("does not read anything on a timer once the socket is open", () => {
    vi.useFakeTimers();
    const page = listener();
    unsubscribe.push(subscribe(page));
    startUpdates();
    FakeSocket.instances[0].onopen?.();
    vi.advanceTimersByTime(5 * 60_000);

    expect(page.onConnect).toHaveBeenCalledTimes(1);
    expect(page.onNotice).not.toHaveBeenCalled();
  });

  it("shows connecting until the socket opens, then connected", () => {
    startUpdates();
    expect(connection.state).toBe("connecting");
    FakeSocket.instances[0].onopen?.();
    expect(connection.state).toBe("connected");
  });

  it("shows disconnected after the socket closes, and stopping leaves it disconnected", () => {
    startUpdates();
    FakeSocket.instances[0].onopen?.();
    FakeSocket.instances[0].onclose?.({ code: 1012 });
    expect(connection.state).toBe("disconnected");
    stopUpdates();
    expect(connection.state).toBe("disconnected");
  });

  it("shows one error toast while the socket is down, and removes it on reconnect", async () => {
    vi.useFakeTimers();
    startUpdates();
    const ws = FakeSocket.instances[0];
    ws.onopen?.();
    expect(toasts).toHaveLength(0);

    ws.onclose?.({ code: 1006 });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.instances.length).toBeGreaterThan(1);
    // A failed retry closes its socket again. It must not add a second toast.
    FakeSocket.instances.at(-1)?.onclose?.({ code: 1006 });
    expect(toasts).toHaveLength(1);
    expect(toasts[0].kind).toBe("error");

    FakeSocket.instances.at(-1)?.onopen?.();
    expect(toasts).toHaveLength(0);
  });

  it("keeps a closed toast away until the socket has been back and drops again", async () => {
    vi.useFakeTimers();
    startUpdates();
    FakeSocket.instances[0].onopen?.();
    FakeSocket.instances[0].onclose?.({ code: 1006 });
    dismissToast(toasts[0].id);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.instances.length).toBeGreaterThan(1);
    FakeSocket.instances.at(-1)?.onclose?.({ code: 1006 });
    expect(toasts).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(60_000);
    FakeSocket.instances.at(-1)?.onopen?.();
    FakeSocket.instances.at(-1)?.onclose?.({ code: 1006 });
    expect(toasts).toHaveLength(1);
  });

  it("drops a message that is not a notice", () => {
    const page = listener();
    unsubscribe.push(subscribe(page));
    startUpdates();
    FakeSocket.instances[0].onmessage?.({ data: "not json" });

    expect(page.onNotice).not.toHaveBeenCalled();
  });
});
