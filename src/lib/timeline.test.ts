import { describe, expect, it } from "vitest";
import type { ActivationView, RevertView, RunProgress } from "./api/types";
import type { DeliverableRow } from "./deliverables";
import { placeRows, timeline } from "./timeline";

const at = (hour: number) => `2026-12-01T${String(hour).padStart(2, "0")}:00Z`;

const step = (
  id: string,
  status: ActivationView["status"],
  opened: number,
  closed?: number,
) =>
  ({
    id,
    step_id: id.replace(/\d$/, ""),
    status,
    activated_at: at(opened),
    closed_at: closed ? at(closed) : null,
  }) as ActivationView;

const revert = (hour: number) => ({ at: at(hour) }) as RevertView;

const order = (items: ActivationView[], reverts: RevertView[] = []) =>
  timeline({ items, reverts, upcoming: [], head_seq: 1 } as RunProgress).map(
    (part) =>
      part.map((entry) => (entry.kind === "step" ? entry.step.id : "revert")),
  );

describe("timeline", () => {
  it("orders finished steps by when they closed, and keeps open ones apart", () => {
    expect(
      order([
        step("draft", "done", 8, 9),
        step("legal", "open", 9),
        step("tech", "open", 9),
        step("law", "done", 9, 12),
        step("money", "done", 9, 10),
      ]),
    ).toEqual([
      ["draft", "money", "law"],
      ["legal", "tech"],
    ]);
  });

  it("puts a revert between the steps before and after it", () => {
    expect(
      order(
        [
          step("draft1", "reverted", 8, 9),
          step("check1", "reverted", 9, 10),
          step("draft2", "done", 10, 11),
          step("check2", "open", 11),
        ],
        [revert(10)],
      ),
    ).toEqual([["draft1", "check1", "revert", "draft2"], ["check2"]]);
  });

  it("puts a step that a cancelled run left open last", () => {
    expect(
      order([step("check", "stopped", 8), step("draft", "done", 8, 9)]),
    ).toEqual([["draft", "check"], []]);
  });
});

describe("placeRows", () => {
  const row = (name: string) => ({ step: name }) as DeliverableRow;

  it("puts data at the latest opening that counts, and the rest at the start", () => {
    const { start, opened } = placeRows(
      [
        step("draft1", "reverted", 8, 9),
        step("draft2", "done", 10, 11),
        step("check1", "done", 11, 12),
        step("check2", "handed_over", 11, 12),
      ],
      [row("begin"), row("draft"), row("check")],
    );
    expect(start).toEqual([row("begin")]);
    expect([...opened]).toEqual([
      ["draft2", row("draft")],
      ["check1", row("check")],
    ]);
  });
});
