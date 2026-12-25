import { describe, expect, it } from "vitest";
import { addStep, EVERY_STEP, stepsOf, withSteps } from "./webhook-events";

const EVENTS = "RunStarted StepCompleted::draft StepCompleted::review";

describe("stepsOf", () => {
  it("lists chosen steps, every step, or none", () => {
    expect(stepsOf(EVENTS, "StepCompleted")).toEqual(["draft", "review"]);
    expect(stepsOf("StepCompleted", "StepCompleted")).toEqual([EVERY_STEP]);
    expect(stepsOf(EVENTS, "RunStarted")).toEqual([EVERY_STEP]);
    expect(stepsOf(EVENTS, "StepActivated")).toEqual([]);
    expect(stepsOf("", "RunStarted")).toEqual([]);
  });
});

describe("withSteps", () => {
  it("changes one event and keeps the step filters of the others", () => {
    expect(withSteps(EVENTS, "RunStarted", [])).toBe(
      "StepCompleted::draft StepCompleted::review",
    );
    expect(withSteps(EVENTS, "StepActivated", ["draft"])).toBe(
      "RunStarted StepActivated::draft StepCompleted::draft StepCompleted::review",
    );
    expect(withSteps(EVENTS, "StepCompleted", [EVERY_STEP])).toBe(
      "RunStarted StepCompleted",
    );
  });

  it("removes the event with its last step, and never widens it to every step", () => {
    expect(withSteps("StepCompleted::draft", "StepCompleted", [])).toBe("");
  });

  it("keeps an event it does not know", () => {
    expect(withSteps("Future::x", "RunStarted", [EVERY_STEP])).toBe(
      "RunStarted Future::x",
    );
  });
});

describe("addStep", () => {
  it("never mixes every step with chosen steps", () => {
    expect(addStep([EVERY_STEP], "draft")).toEqual(["draft"]);
    expect(addStep(["draft"], "review")).toEqual(["draft", "review"]);
    expect(addStep(["draft", "review"], EVERY_STEP)).toEqual([EVERY_STEP]);
  });
});
