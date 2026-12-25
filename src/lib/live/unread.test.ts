import { beforeEach, describe, expect, it, vi } from "vitest";

describe("noteTasks", () => {
  let noteTasks: typeof import("./unread.svelte").noteTasks;
  let unread: typeof import("./unread.svelte").unread;

  beforeEach(async () => {
    // Each test starts with no baseline and a clear dot.
    vi.resetModules();
    ({ noteTasks, unread } = await import("./unread.svelte"));
  });

  it("sets the baseline without lighting the dot", () => {
    noteTasks(["a", "b"], false);
    expect(unread.tasks).toBe(false);
  });

  it("lights the dot for a task that was not there before", () => {
    noteTasks(["a"], false);
    noteTasks(["a", "b"], false);
    expect(unread.tasks).toBe(true);
  });

  it("does not light the dot for a task that went away", () => {
    noteTasks(["a", "b"], false);
    noteTasks(["a"], false);
    expect(unread.tasks).toBe(false);
  });

  it("does not light the dot while the dashboard is open", () => {
    noteTasks(["a"], true);
    noteTasks(["a", "b"], true);
    expect(unread.tasks).toBe(false);
  });

  it("keeps a task seen on the dashboard from lighting the dot later", () => {
    noteTasks(["a"], true);
    noteTasks(["a", "b"], true);
    noteTasks(["a", "b"], false);
    expect(unread.tasks).toBe(false);
  });
});
