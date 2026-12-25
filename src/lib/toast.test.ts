import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  dismissToast,
  pauseToast,
  resumeToast,
  showToast,
  toastSettings,
  toasts,
} from "./toast.svelte";

describe("toasts", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    toasts.length = 0;
    toastSettings.set(5);
  });
  afterEach(() => vi.useRealTimers());

  it("removes a message after the chosen time", () => {
    showToast("Done");
    expect(toasts.map((t) => t.message)).toEqual(["Done"]);
    vi.advanceTimersByTime(4_999);
    expect(toasts).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toasts).toHaveLength(0);
  });

  it("uses the duration the user chose", () => {
    toastSettings.set(10);
    showToast("Done");
    vi.advanceTimersByTime(9_999);
    expect(toasts).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toasts).toHaveLength(0);
  });

  it("keeps an error until it is dismissed", () => {
    showToast("Failed", "error");
    vi.advanceTimersByTime(60_000);
    expect(toasts.map((t) => t.message)).toEqual(["Failed"]);
    dismissToast(toasts[0].id);
    expect(toasts).toHaveLength(0);
  });

  it("marks a message that times out, but not one dismissed by hand", () => {
    showToast("Timed out");
    showToast("Dismissed");
    const [timed, dismissed] = toasts;
    dismissToast(dismissed.id);
    expect(dismissed.expired).toBeUndefined();
    vi.advanceTimersByTime(5_000);
    expect(toasts).toHaveLength(0);
    expect(timed.expired).toBe(true);
  });

  it("keeps the kind of each message", () => {
    showToast("Saved");
    showToast("Careful", "warning");
    showToast("Failed", "error");
    expect(toasts.map((t) => t.kind)).toEqual(["status", "warning", "error"]);
  });

  it("does not count down while paused, and resumes with the time left", () => {
    showToast("Done");
    vi.advanceTimersByTime(2_000);
    pauseToast(toasts[0].id);
    vi.advanceTimersByTime(60_000);
    expect(toasts).toHaveLength(1);
    resumeToast(toasts[0].id);
    vi.advanceTimersByTime(2_999);
    expect(toasts).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toasts).toHaveLength(0);
  });

  it("removes a dismissed message and ignores its timer", () => {
    showToast("Done");
    const id = toasts[0].id;
    dismissToast(id);
    showToast("Next");
    vi.advanceTimersByTime(5_000);
    expect(toasts).toHaveLength(0);
    dismissToast(id);
    expect(toasts).toHaveLength(0);
  });
});
