import { expect, test, type Page, type WebSocketRoute } from "./stubbed";

// Working on tasks in the page of their run. The engine is stubbed, with two parallel steps for the
// reader, whose forms have the same field name.
const person = (name: string) => ({ id: `id-${name}`, display_name: name });
const RUN = "0b6f2c1e-3d4a-4b5c-8d6e-7f8091a2b3c4";
const names: Record<string, string> = {
  draft: "Draft",
  legal: "Legal",
  money: "Budget",
  sign: "Sign-off",
};

async function open(page: Page, path: string) {
  const sent: { path: string; body: { head_seq: number; data: unknown } }[] =
    [];
  const state = { head_seq: 5, done: ["draft"], open: ["legal", "money"] };
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket("**/api/v1/updates", (ws) => (socket = ws));
  const task = (step: string) => ({
    id: `t-${step}`,
    run_id: RUN,
    activation_id: `a-${step}`,
    step_id: step,
    step_name: names[step],
    action_label: `Send ${names[step]}`,
    done_label: `${names[step]} sent`,
    status: "waiting",
    head_seq: state.head_seq,
    form: {
      type: "object",
      properties: { note: { type: "string", maxLength: 100, title: "Note" } },
    },
    candidates: {},
  });
  const activation = (step: string, status: string, i: number) => ({
    id: `a-${step}`,
    step_id: step,
    step_name: names[step],
    status,
    activated_at: "2026-12-01T09:00:00Z",
    closed_at: status === "done" ? `2026-12-01T1${i}:00:00Z` : null,
    waiting_on: [],
    done_by: [],
    undoes: null,
  });
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    const json = (body: unknown) => route.fulfill({ json: body });
    const mine = state.open.filter((step) => step !== "sign");
    if (path === "/auth/me")
      return json({ ...person("Jane"), groups: [], is_admin: false });
    if (path === "/tasks")
      return json({ items: mine.map(task), next_cursor: null });
    const step = /^\/tasks\/t-(\w+)/.exec(path)?.[1];
    if (step && path.endsWith("/submissions")) {
      sent.push({ path, body: route.request().postDataJSON() });
      state.head_seq += 1;
      state.open = state.open.filter((s) => s !== step);
      state.done.push(step);
      return json({});
    }
    if (step) return json(task(step));
    if (path === `/runs/${RUN}`)
      return json({
        id: RUN,
        definition_id: "d1",
        starter_id: "id-Joe",
        name: "Q1 budget",
        status: "running",
        head_seq: state.head_seq,
        started_at: "2026-12-01T09:00:00Z",
        completed_at: null,
        active_steps: [],
        results: [],
      });
    if (path === `/runs/${RUN}/activations`)
      return json({
        items: [
          ...state.open.map((s) => activation(s, "open", 0)),
          ...state.done.map((s, i) => activation(s, "done", i)),
        ],
        upcoming: [],
        reverts: [],
        head_seq: state.head_seq,
      });
    if (path === `/runs/${RUN}/deliverables`)
      return json({
        steps: { start: { topic: "Travel" }, draft: { total: 1200 } },
        names: { start: null, draft: "Draft" },
        labels: { start: { topic: "Topic" }, draft: { total: "Total" } },
        links: {},
        head_seq: state.head_seq,
      });
    return route.fulfill({ status: 404, json: { type: "about:blank" } });
  });
  await page.goto(path);
  /** Changes the run as someone else would, and says so on the update socket. */
  const change = (next: Partial<typeof state>) => {
    Object.assign(state, next, { head_seq: state.head_seq + 1 });
    socket!.send(JSON.stringify({ run_id: RUN, head_seq: state.head_seq }));
  };
  const step = (name: string) =>
    page
      .getByRole("region", { name: "Steps" })
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name, exact: true }) });
  return { sent, change, step };
}

test("each step has its data, and the start has those of the start form", async ({
  page,
}) => {
  const { step } = await open(page, `/runs/${RUN}`);
  await expect(step("Started")).toContainText(/Topic\s*Travel/);
  await expect(step("Draft")).toContainText(/Total\s*1200/);
  await expect(step("Legal").getByLabel("Note")).toBeVisible();
  await expect(step("Budget").getByLabel("Note")).toBeVisible();
  // Only administrators have this.
  await expect(page.getByRole("button", { name: "Cancel run" })).toHaveCount(0);
});

test("the address of a task leads to its step", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 400 });
  await open(page, "/tasks/t-money");
  await expect(page).toHaveURL(new RegExp(`/runs/${RUN}#a-money$`));
  const heading = page.getByRole("heading", { name: "Budget", exact: true });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
});

test("a change of the run keeps what is typed, and the focus", async ({
  page,
}) => {
  const { sent, change, step } = await open(page, `/runs/${RUN}`);
  const note = step("Budget").getByLabel("Note");
  await note.fill("My words");
  change({ open: ["money", "sign"], done: ["draft", "legal"] });
  await expect(step("Sign-off")).toBeVisible();
  await expect(step("Legal").getByLabel("Note")).toHaveCount(0);
  await expect(note).toHaveValue("My words");
  await expect(note).toBeFocused();
  // The form is sent for the run as the page now shows it.
  await page.getByRole("button", { name: "Send Budget" }).click();
  await expect
    .poll(() => sent)
    .toEqual([
      {
        path: "/tasks/t-money/submissions",
        body: { head_seq: 6, data: { note: "My words" } },
      },
    ]);
});

test("after a step, the reader goes on with their next one", async ({
  page,
}) => {
  const { sent, step } = await open(page, `/runs/${RUN}`);
  const other = step("Budget").getByLabel("Note");
  await other.fill("Later");
  await step("Legal").getByLabel("Note").fill("Fine");
  await page.getByRole("button", { name: "Send Legal" }).click();
  await expect(page.getByText("Legal sent", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Budget", exact: true }),
  ).toBeFocused();
  await expect(other).toHaveValue("Later");

  // The first submission changed the run. The second form is not outdated by that.
  await page.getByRole("button", { name: "Send Budget" }).click();
  await expect(
    page.getByRole("heading", { name: "Budget", exact: true }),
  ).toBeFocused();
  await expect(page.getByRole("button", { name: /^Send / })).toHaveCount(0);
  expect(sent.map(({ body }) => body)).toEqual([
    { head_seq: 5, data: { note: "Fine" } },
    { head_seq: 6, data: { note: "Later" } },
  ]);
});
