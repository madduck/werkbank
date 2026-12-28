import type { MessageKey } from "#lib/i18n/en";

/** The run events a webhook can receive (engine docs/processes.md). */
export interface RunEvent {
  name: string;
  description: MessageKey;
  /** Whether the event belongs to a step, so a webhook can receive it for some steps only. */
  step: boolean;
}

export const EVENTS: RunEvent[] = [
  { name: "RunStarted", step: false, description: "webhooks.event.RunStarted" },
  {
    name: "StepActivated",
    step: true,
    description: "webhooks.event.StepActivated",
  },
  {
    name: "TaskCreated",
    step: true,
    description: "webhooks.event.TaskCreated",
  },
  {
    name: "TaskSubmitted",
    step: true,
    description: "webhooks.event.TaskSubmitted",
  },
  {
    name: "ActivationClosed",
    step: true,
    description: "webhooks.event.ActivationClosed",
  },
  {
    name: "StepCompleted",
    step: true,
    description: "webhooks.event.StepCompleted",
  },
  {
    name: "EscalationFired",
    step: true,
    description: "webhooks.event.EscalationFired",
  },
  {
    name: "RunCompleted",
    step: false,
    description: "webhooks.event.RunCompleted",
  },
  {
    name: "RunCancelled",
    step: false,
    description: "webhooks.event.RunCancelled",
  },
  {
    name: "RunArchived",
    step: false,
    description: "webhooks.event.RunArchived",
  },
  {
    name: "RunRenamed",
    step: false,
    description: "webhooks.event.RunRenamed",
  },
  {
    name: "RunReverted",
    step: false,
    description: "webhooks.event.RunReverted",
  },
  {
    name: "RevertUndone",
    step: false,
    description: "webhooks.event.RevertUndone",
  },
];

const entries = (events: string) => events.split(/\s+/).filter(Boolean);
export const eventOf = (token: string) => token.split("::", 1)[0];

const order = (token: string) => {
  const index = EVENTS.findIndex((e) => e.name === eventOf(token));
  return index < 0 ? EVENTS.length : index;
};

/** The tokens of a webhook: `Event` for every step, or `Event::step` for one step. */
export const tokensOf = (events: string): string[] => entries(events);

/**
 * Adds or removes one token and keeps every other one. A token for every step replaces the step
 * tokens of its event, and a step token replaces the every-step token of its event.
 */
export function toggleToken(
  events: string,
  token: string,
  on: boolean,
): string {
  const event = eventOf(token);
  const kept = entries(events).filter((t) => {
    if (t === token) return false;
    if (!on) return true;
    return token === event ? eventOf(t) !== event : t !== event;
  });
  return (on ? [...kept, token] : kept)
    .sort((a, b) => order(a) - order(b))
    .join(" ");
}
