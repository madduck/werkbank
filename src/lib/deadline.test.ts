import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dueText, isOverdue } from "./deadline";
import { formatTime } from "./time";

const DEADLINE = "2026-12-31T23:59:00+01:00";

describe("dueText", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("gives nothing for a step without a due date", () => {
    expect(dueText(null)).toBeNull();
    expect(isOverdue(null)).toBe(false);
  });

  it("says when a step is due, in the reader’s zone", () => {
    vi.setSystemTime("2026-12-31T22:58:59Z");
    expect(dueText(DEADLINE)).toBe(`due ${formatTime(DEADLINE)}`);
    expect(dueText("2026-12-31T22:59:00Z")).toBe(dueText(DEADLINE));
  });

  it("says since when a step is overdue", () => {
    vi.setSystemTime("2026-12-31T22:59:01Z");
    expect(isOverdue(DEADLINE)).toBe(true);
    expect(dueText(DEADLINE)).toBe(`overdue since ${formatTime(DEADLINE)}`);
  });

  it("gives nothing for a value that is not a date", () => {
    expect(dueText("next tuesday")).toBeNull();
    expect(isOverdue("next tuesday")).toBe(false);
  });
});
