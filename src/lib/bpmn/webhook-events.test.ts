import { describe, expect, it } from "vitest";
import { toggleToken, tokensOf } from "./webhook-events";

const EVENTS = "RunStarted StepCompleted::draft StepCompleted::review";

describe("tokensOf", () => {
  it("lists the tokens of a webhook in order", () => {
    expect(tokensOf(EVENTS)).toEqual([
      "RunStarted",
      "StepCompleted::draft",
      "StepCompleted::review",
    ]);
    expect(tokensOf("")).toEqual([]);
  });
});

describe("toggleToken", () => {
  it("adds a token in event order and keeps the others", () => {
    expect(toggleToken(EVENTS, "RunCompleted", true)).toBe(
      "RunStarted StepCompleted::draft StepCompleted::review RunCompleted",
    );
    expect(toggleToken("", "TaskCreated::draft", true)).toBe(
      "TaskCreated::draft",
    );
  });

  it("removes exactly one token", () => {
    expect(toggleToken(EVENTS, "StepCompleted::draft", false)).toBe(
      "RunStarted StepCompleted::review",
    );
    expect(toggleToken("StepCompleted", "StepCompleted", false)).toBe("");
  });

  it("makes every step replace the step tokens of its event", () => {
    expect(toggleToken(EVENTS, "StepCompleted", true)).toBe(
      "RunStarted StepCompleted",
    );
  });

  it("makes a step replace the every-step token of its event", () => {
    expect(
      toggleToken("RunStarted StepCompleted", "StepCompleted::draft", true),
    ).toBe("RunStarted StepCompleted::draft");
  });

  it("does not touch the steps of other events", () => {
    expect(toggleToken(EVENTS, "TaskCreated::draft", true)).toBe(
      "RunStarted TaskCreated::draft StepCompleted::draft StepCompleted::review",
    );
  });

  it("keeps an event it does not know", () => {
    expect(toggleToken("Future::x", "RunStarted", true)).toBe(
      "RunStarted Future::x",
    );
  });
});
