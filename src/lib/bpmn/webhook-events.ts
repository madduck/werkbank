/** The run events a webhook can receive (engine docs/processes.md). */
export interface RunEvent {
  name: string;
  description: string;
  /** Whether the event belongs to a step, so a webhook can receive it for some steps only. */
  step: boolean;
}

export const EVENTS: RunEvent[] = [
  { name: "RunStarted", step: false, description: "Someone starts a run." },
  {
    name: "StepActivated",
    step: true,
    description: "A step begins. Includes the IDs of the people who can do it.",
  },
  {
    name: "TaskCreated",
    step: true,
    description: "One person gets a task. Sent once for each person.",
  },
  {
    name: "TaskSubmitted",
    step: true,
    description:
      "Someone submits their task. Includes the IDs of people picked in the form, but no other answers.",
  },
  {
    name: "ActivationClosed",
    step: true,
    description: "Enough people are done, so nobody else can submit.",
  },
  {
    name: "StepCompleted",
    step: true,
    description: "A step is finished and the process moves on.",
  },
  { name: "RunCompleted", step: false, description: "A run reaches its end." },
  {
    name: "RunCancelled",
    step: false,
    description: "An administrator stops a run. Includes the reason.",
  },
  {
    name: "RunArchived",
    step: false,
    description: "An administrator archives a cancelled run.",
  },
  {
    name: "RunRenamed",
    step: false,
    description: "A run gets a new name. Includes the name.",
  },
];

/** Stands for every step, including steps added later. No BPMN ID can contain `*`. */
export const EVERY_STEP = "*";

const entries = (events: string) => events.split(/\s+/).filter(Boolean);
const eventOf = (entry: string) => entry.split("::", 1)[0];

/**
 * The steps for which a webhook receives an event: step IDs, `EVERY_STEP`, or none if it does not
 * receive the event. An event without steps counts as received for `EVERY_STEP`.
 */
export function stepsOf(events: string, event: string): string[] {
  return entries(events)
    .filter((entry) => eventOf(entry) === event)
    .map((entry) =>
      entry === event ? EVERY_STEP : entry.slice(event.length + 2),
    );
}

/**
 * Replaces the steps of one event and keeps every other entry. An empty list removes the event, so
 * removing the last step never means "every step".
 */
export function withSteps(
  events: string,
  event: string,
  steps: string[],
): string {
  const order = (entry: string) => {
    const index = EVENTS.findIndex((e) => e.name === eventOf(entry));
    return index < 0 ? EVENTS.length : index;
  };
  return [
    ...entries(events).filter((entry) => eventOf(entry) !== event),
    ...steps.map((step) => (step === EVERY_STEP ? event : `${event}::${step}`)),
  ]
    .sort((a, b) => order(a) - order(b))
    .join(" ");
}

/** Adds a step. `EVERY_STEP` replaces chosen steps, and a chosen step replaces `EVERY_STEP`. */
export function addStep(steps: string[], step: string): string[] {
  return step === EVERY_STEP
    ? [EVERY_STEP]
    : [...steps.filter((s) => s !== EVERY_STEP), step];
}
