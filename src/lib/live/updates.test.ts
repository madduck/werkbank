import { describe, expect, it } from "vitest";
import {
  closeAction,
  coalesce,
  parseNotice,
  reconnectDelay,
  shouldReadRun,
  socketUrl,
} from "./updates";

const RUN = "0b6f2c1e-3d4a-4b5c-8d6e-7f8091a2b3c4";

describe("socketUrl", () => {
  it("uses the page origin as wss on https and ws on http", () => {
    expect(socketUrl("https://werkbank.example.org")).toBe(
      "wss://werkbank.example.org/api/v1/updates",
    );
    expect(socketUrl("http://localhost:5173")).toBe(
      "ws://localhost:5173/api/v1/updates",
    );
  });
});

describe("parseNotice", () => {
  it("reads a well-formed notice", () => {
    expect(parseNotice(JSON.stringify({ run_id: RUN, head_seq: 7 }))).toEqual({
      run_id: RUN,
      head_seq: 7,
    });
  });

  it("rejects anything that is not a notice", () => {
    expect(parseNotice("not json")).toBeNull();
    expect(parseNotice("null")).toBeNull();
    expect(
      parseNotice(JSON.stringify({ run_id: "x", head_seq: 1 })),
    ).toBeNull();
    expect(
      parseNotice(JSON.stringify({ run_id: RUN, head_seq: "7" })),
    ).toBeNull();
    expect(
      parseNotice(JSON.stringify({ run_id: RUN, head_seq: -1 })),
    ).toBeNull();
    expect(
      parseNotice(JSON.stringify({ run_id: RUN, head_seq: 1.5 })),
    ).toBeNull();
    expect(parseNotice(new ArrayBuffer(4))).toBeNull();
  });
});

describe("reconnectDelay", () => {
  it("doubles from one second and stops at thirty", () => {
    expect([0, 1, 2, 3].map(reconnectDelay)).toEqual([
      1_000, 2_000, 4_000, 8_000,
    ]);
    expect(reconnectDelay(10)).toBe(30_000);
  });
});

describe("closeAction", () => {
  it("reconnects at once after 1012, the server lost track of changes", () => {
    expect(closeAction(1012)).toBe("reconnect");
  });

  it("checks the session after 4401 and after a refused handshake (1006)", () => {
    expect(closeAction(4401)).toBe("probe");
    expect(closeAction(1006)).toBe("probe");
  });
});

describe("shouldReadRun", () => {
  const notice = { run_id: RUN, head_seq: 8 };

  it("reads a newer revision of the open run", () => {
    expect(shouldReadRun(notice, { runId: RUN, headSeq: 7 })).toBe(true);
  });

  it("skips the same or an older revision, such as the echo of our own submission", () => {
    expect(shouldReadRun(notice, { runId: RUN, headSeq: 8 })).toBe(false);
    expect(shouldReadRun(notice, { runId: RUN, headSeq: 9 })).toBe(false);
  });

  it("ignores notices for other runs and pages without an open run", () => {
    expect(
      shouldReadRun(notice, {
        runId: "1b6f2c1e-3d4a-4b5c-8d6e-7f8091a2b3c4",
        headSeq: 0,
      }),
    ).toBe(false);
    expect(shouldReadRun(notice, null)).toBe(false);
  });
});

describe("coalesce", () => {
  it("runs the task once per call when calls do not overlap", async () => {
    let runs = 0;
    const go = coalesce(async () => {
      runs += 1;
    });
    go();
    await new Promise((resolve) => setTimeout(resolve, 0));
    go();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(runs).toBe(2);
  });

  it("does not drop a call made during a run, and collapses several into one rerun", async () => {
    let runs = 0;
    let release: () => void = () => undefined;
    const go = coalesce(
      () =>
        new Promise<void>((resolve) => {
          runs += 1;
          release = resolve;
        }),
    );
    go();
    go();
    go();
    expect(runs).toBe(1);
    release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(runs).toBe(2);
    release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(runs).toBe(2);
  });
});
