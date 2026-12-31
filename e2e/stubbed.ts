import { test as base } from "@playwright/test";

export {
  expect,
  type Page,
  type Route,
  type WebSocketRoute,
} from "@playwright/test";

/**
 * The test function for specs that stub the engine. It also stubs the update socket, which opens and
 * stays silent. Without that, the message about the lost connection covers part of the page.
 */
export const test = base.extend<{ socket: void }>({
  socket: [
    async ({ page }, use) => {
      await page.routeWebSocket("**/api/v1/updates", () => {});
      await use();
    },
    { auto: true },
  ],
});

interface StubbedTask {
  id: string;
  activation_id: string;
  step_id: string;
  step_name: string;
  status: string;
  deadline_at?: string | null;
  next_escalation?: string | null;
}

/**
 * What the run page reads around one task of run `r1`, or undefined for other paths. The step is open
 * while the task waits. A spec answers `/tasks/t1` and `/tasks/t1/submissions` itself.
 */
export function aroundTask(path: string, task: StubbedTask): unknown {
  const waiting = task.status === "waiting";
  const run = { status: "running", head_seq: 3, completed_at: null };
  const answers: Record<string, unknown> = {
    "/auth/me": { id: "u1", display_name: "Jane", groups: [], is_admin: false },
    "/tasks": { items: waiting ? [task] : [], next_cursor: null },
    "/runs/r1": {
      ...run,
      id: "r1",
      definition_id: "d1",
      starter_id: "u2",
      name: "Q1 budget",
      started_at: "2026-12-01T09:00:00Z",
      active_steps: [],
      results: [],
    },
    "/runs/r1/activations": {
      items: [
        {
          id: task.activation_id,
          step_id: task.step_id,
          step_name: task.step_name,
          status: waiting ? "open" : "done",
          activated_at: "2026-12-01T09:00:00Z",
          closed_at: waiting ? null : "2026-12-01T10:00:00Z",
          deadline_at: task.deadline_at ?? null,
          waiting_on: [],
          done_by: [],
          tally: null,
          can_close: false,
          next_escalation: task.next_escalation ?? null,
          out_of_time: false,
          undoes: null,
        },
      ],
      upcoming: [],
      reverts: [],
      head_seq: 3,
    },
    "/runs/r1/deliverables": {
      steps: {},
      names: {},
      labels: {},
      links: {},
      head_seq: 3,
    },
  };
  return answers[path];
}
