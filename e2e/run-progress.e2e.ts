import { expect, test, type WebSocketRoute } from "./stubbed";

// The steps of a run on its page. The engine is stubbed, and the test sends the change notice.
const RUN = "0b6f2c1e-3d4a-4b5c-8d6e-7f8091a2b3c4";
const person = (name: string) => ({ id: `id-${name}`, display_name: name });
const step = (id: string, name: string | null, rest: object) => ({
  id: `a-${id}`,
  step_id: id,
  step_name: name,
  activated_at: "2026-12-01T09:00:00Z",
  closed_at: null,
  deadline_at: null,
  waiting_on: [],
  done_by: [],
  tally: null,
  can_close: false,
  undoes: null as string[] | null,
  ...rest,
});
const DRAFT = step("draft", "Draft", {
  status: "done",
  closed_at: "2026-12-01T10:00:00Z",
  done_by: [{ ...person("Jane"), proxy: false, choice: null, reason: null }],
});

test.use({ timezoneId: "UTC" });
test.beforeEach(({ page }) => page.clock.setFixedTime("2026-12-02T09:00:01Z"));

test("a run shows its finished, open and coming steps, and follows a change", async ({
  page,
}) => {
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket("**/api/v1/updates", (ws) => (socket = ws));
  let state = {
    status: "running",
    head_seq: 5,
    items: [
      DRAFT,
      step("approve", "Approve", {
        status: "open",
        deadline_at: "2026-12-02T09:00:00Z",
        next_escalation: "assign",
        waiting_on: [person("Ben"), person("Mary")],
        done_by: [
          { ...person("Joe"), proxy: true, choice: null, reason: null },
        ],
      }),
    ],
    upcoming: [
      { id: "publish", name: null as string | null, certain: true },
      { id: "fix", name: "Fix", certain: false },
    ],
    reverts: [] as object[],
  };
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace("/api/v1", "");
    if (path === "/auth/me")
      return route.fulfill({
        json: {
          ...person("Ben"),
          email: null,
          groups: [],
          is_admin: false,
          has_local_password: false,
          locale: null,
        },
      });
    if (path === `/runs/${RUN}`)
      return route.fulfill({
        json: {
          id: RUN,
          definition_id: "d1",
          starter_id: "id-Jane",
          name: "Q1 budget",
          status: state.status,
          head_seq: state.head_seq,
          started_at: "2026-12-01T09:00:00Z",
          completed_at: null,
          active_steps: [],
          results: [],
        },
      });
    if (path === `/runs/${RUN}/activations`)
      return route.fulfill({ json: state });
    if (path === "/tasks" && url.searchParams.get("run") === RUN)
      return route.fulfill({
        json: {
          items:
            state.status === "running"
              ? [{ id: "t1", activation_id: "a-approve" }]
              : [],
          next_cursor: null,
        },
      });
    if (path === "/tasks/t1")
      return route.fulfill({
        json: {
          id: "t1",
          activation_id: "a-approve",
          step_id: "approve",
          status: "waiting",
          head_seq: 5,
          form: null,
        },
      });
    if (path === `/runs/${RUN}/deliverables`)
      return route.fulfill({
        json: { steps: {}, names: {}, labels: {}, links: {}, head_seq: 5 },
      });
    return route.fulfill({ status: 404, json: { type: "about:blank" } });
  });
  await page.goto(`/runs/${RUN}`);

  const steps = page
    .getByRole("region", { name: "Steps" })
    .getByRole("listitem");
  await expect(steps).toHaveText([
    /Started\s+2026-12-01T09:00:00\+00:00/,
    /Draft\s+Done 2026-12-01T10:00:00\+00:00\s+Done by Jane/,
    /Approve\s+Open since 2026-12-01T09:00:00\+00:00\s+overdue since 2026-12-02T09:00:00\+00:00\s+· Then other people get it\.\s+Done by Joe \(recorded by an administrator\)\s+Waiting on Ben, Mary/,
    /publish\s+Not started/,
    /Fix\s+May follow/,
  ]);
  // Only the step that waits for the reader has a form.
  const submit = steps.getByRole("button", { name: "Submit" });
  await expect(submit).toHaveCount(1);

  state = {
    status: "cancelled",
    head_seq: 6,
    items: [
      DRAFT,
      step("approve", "Approve", {
        status: "stopped",
        done_by: [
          { ...person("Joe"), proxy: true, choice: "veto", reason: "No total" },
        ],
      }),
    ],
    upcoming: [],
    reverts: [
      {
        by: null,
        at: "2026-12-01T10:30:00Z",
        reason: null,
        step_id: "draft",
        step_name: "Draft",
        blocked_step_id: "approve",
        blocked_step_name: "Approve",
        blocked_outcome: "veto",
        undone_by: null,
        can_undo: false,
        discards: [],
      },
    ],
  };
  socket!.send(JSON.stringify({ run_id: RUN, head_seq: 6 }));
  await expect(
    page.getByText("Approve was blocked, so the run went back to Draft."),
  ).toBeVisible();
  await expect(steps.last()).toHaveText(
    /Approve\s+Stopped\s+Done by Joe \(blocked\)\s+Joe: No total/,
  );
  await expect(submit).toHaveCount(0);
});
