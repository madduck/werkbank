import { beforeEach, describe, expect, it, vi } from "vitest";

describe("noteTasks", () => {
  let noteTasks: typeof import("./unread.svelte").noteTasks;
  let unread: typeof import("./unread.svelte").unread;

  beforeEach(async () => {
    vi.resetModules();
    ({ noteTasks, unread } = await import("./unread.svelte"));
  });

  it("lights the dot while tasks are open", () => {
    noteTasks(["a"]);
    expect(unread.tasks).toBe(true);
  });

  it("keeps the dot lit while tasks remain", () => {
    noteTasks(["a", "b"]);
    noteTasks(["a"]);
    expect(unread.tasks).toBe(true);
  });

  it("clears the dot when no tasks are left", () => {
    noteTasks(["a"]);
    noteTasks([]);
    expect(unread.tasks).toBe(false);
  });
});
