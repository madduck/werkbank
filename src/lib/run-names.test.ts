import { describe, expect, it } from "vitest";
import { runTitle } from "./run-names";
import { formatTime } from "./time";
import type { RunView } from "./api/types";

const run = (started_at: string, name: string | null = null) =>
  ({ id: "0b1f2c3d-0000", started_at, name }) as RunView;

describe("runTitle", () => {
  it("tells two runs of one process apart by their start time", () => {
    const first = runTitle(run("2026-12-22T08:00:00Z"), "Team sign-off");
    const second = runTitle(run("2026-12-22T09:30:00Z"), "Team sign-off");
    expect(first).toBe(
      `Team sign-off, started ${formatTime("2026-12-22T08:00:00Z")}`,
    );
    expect(second).not.toBe(first);
  });

  it("shows the name the starter gave the run", () => {
    expect(
      runTitle(run("2026-12-22T08:00:00Z", "Q1 budget"), "Team sign-off"),
    ).toBe("Q1 budget");
  });

  it("falls back to the run id until the process name is known", () => {
    expect(runTitle(run("2026-12-22T08:00:00Z"), undefined)).toMatch(
      /^0b1f2c3d, started /,
    );
  });
});
