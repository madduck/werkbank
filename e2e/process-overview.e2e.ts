import { expect, test, type Page } from "./stubbed";

// The process overview on the run and task pages. The engine is stubbed; the diagram is the real bpmn-js.
const RUN = "0b6f2c1e-3d4a-4b5c-8d6e-7f8091a2b3c4";
const DEFINITION = "5e1d7a2b-9c3f-4e8a-b6d0-1a2b3c4d5e6f";
const TASK = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
const person = { id: "id-Ben", display_name: "Ben" };

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="urn:test">
  <bpmn:process id="p" isExecutable="false">
    <bpmn:startEvent id="start"/>
    <bpmn:task id="draft" name="Draft"/>
    <bpmn:task id="approve" name="Approve"/>
    <bpmn:task id="publish" name="Publish"/>
    <bpmn:endEvent id="end"/>
    <bpmn:sequenceFlow id="f1" sourceRef="start" targetRef="draft"/>
    <bpmn:sequenceFlow id="f2" sourceRef="draft" targetRef="approve"/>
    <bpmn:sequenceFlow id="f3" sourceRef="approve" targetRef="publish"/>
    <bpmn:sequenceFlow id="f4" sourceRef="publish" targetRef="end"/>
  </bpmn:process>
</bpmn:definitions>`;

const step = (step_id: string, name: string, status: string, rest = {}) => ({
  id: `a-${step_id}`,
  step_id,
  step_name: name,
  status,
  activated_at: "2026-12-01T09:00:00Z",
  closed_at: status === "done" ? "2026-12-01T10:00:00Z" : null,
  deadline_at: null,
  waiting_on: [],
  done_by: [],
  tally: null,
  can_close: false,
  next_escalation: null,
  out_of_time: false,
  undoes: null,
  ...rest,
});

const progress = {
  items: [
    step("draft", "Draft", "done", {
      done_by: [{ ...person, proxy: false, choice: null, reason: null }],
    }),
    step("approve", "Approve", "open"),
  ],
  upcoming: [{ id: "publish", name: "Publish", certain: true }],
  reverts: [],
  head_seq: 5,
};

const run = {
  id: RUN,
  definition_id: DEFINITION,
  starter_id: "id-Jane",
  name: "Q1 budget",
  status: "running",
  head_seq: 5,
  started_at: "2026-12-01T09:00:00Z",
  completed_at: null,
  active_steps: [],
  results: [],
};

const task = {
  id: TASK,
  run_id: RUN,
  activation_id: "a-approve",
  step_id: "approve",
  step_name: "Approve",
  action_label: null,
  done_label: null,
  status: "waiting",
  head_seq: 5,
  deadline_at: null,
  next_escalation: null,
  handed_over: false,
  form: null,
  time_zone: null,
  inputs: [],
  returned: null,
  previous: null,
  unapproved: null,
  can_abstain: false,
  can_block: false,
  candidates: {},
};

test.use({ timezoneId: "UTC" });

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/auth/me")
      return json({
        ...person,
        email: null,
        groups: [],
        is_admin: false,
        has_local_password: false,
        locale: null,
      });
    if (path === `/definitions/${DEFINITION}/xml`)
      return route.fulfill({ body: XML, contentType: "application/xml" });
    if (path === `/runs/${RUN}`) return json(run);
    if (path === `/runs/${RUN}/activations`) return json(progress);
    if (path === "/tasks") return json({ items: [], next_cursor: null });
    if (path === `/runs/${RUN}/deliverables`)
      return route.fulfill({ status: 404, json: {} });
    if (path === `/tasks/${TASK}`) return json(task);
    return route.fulfill({ status: 404, json: {} });
  });
});

/** The process is in the middle of the page, whole, near the top, and its box has no empty space. */
async function expectSnug(page: Page) {
  const overview = page.getByRole("region", { name: "Process overview" });
  const box = async (selector: string) =>
    (await overview.locator(selector).boundingBox())!;
  await expect(overview.locator(".djs-container[inert]")).toBeVisible();
  const canvas = await box(".process-overview");
  const start = await box('[data-element-id="start"]');
  const end = await box('[data-element-id="end"]');
  const step = await box('[data-element-id="draft"]');
  const logo = await box(".bjs-powered-by");
  const header = (await page.locator("header").first().boundingBox())!;
  const middle = (start.x + end.x + end.width) / 2;
  expect(Math.abs(middle - (header.x + header.width / 2))).toBeLessThan(12);
  expect(start.x).toBeGreaterThanOrEqual(canvas.x);
  expect(end.x + end.width).toBeLessThanOrEqual(canvas.x + canvas.width);
  expect(canvas.height).toBeLessThan(step.height + 90);
  // The licence of bpmn-js: the logo stays visible and nothing overlaps it.
  expect(logo.y).toBeGreaterThanOrEqual(step.y + step.height);
  expect(logo.y + logo.height).toBeLessThanOrEqual(canvas.y + canvas.height);
  return canvas;
}

test("the overview fits the process, follows the window and stays still", async ({
  page,
}) => {
  await page.goto(`/runs/${RUN}`);
  const wide = await expectSnug(page);
  const status = (await page
    .getByText("Status", { exact: true })
    .boundingBox())!;
  expect(wide.y).toBeLessThan(status.y);

  await page.mouse.move(wide.x + wide.width / 2, wide.y + 40);
  await page.mouse.down();
  await page.mouse.move(wide.x + wide.width / 2 + 150, wide.y + 40);
  await page.mouse.up();
  await expectSnug(page);

  // The wheel scrolls the page, and neither moves nor zooms the process.
  const step = page.locator('.process-overview [data-element-id="draft"]');
  const before = (await step.boundingBox())!;
  await page.setViewportSize({ width: 1280, height: 300 });
  await page.mouse.move(wide.x + wide.width / 2, wide.y + 40);
  await page.mouse.wheel(0, 60);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(60);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -200);
  await page.keyboard.up("Control");
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(() => step.boundingBox()).toEqual(before);

  await page.setViewportSize({ width: 360, height: 800 });
  await expect
    .poll(
      async () =>
        (await page.locator(".process-overview").boundingBox())!.width,
    )
    .toBeLessThanOrEqual(312);
  await expectSnug(page);
});

/** Checks the marks, the colours that they give, and the same in words. */
async function expectMarks(page: Page) {
  const part = (id: string) =>
    page.locator(`.process-overview [data-element-id="${id}"]`);
  await expect(part("draft")).toHaveClass(/pw-done/);
  await expect(part("approve")).toHaveClass(/pw-current/);
  for (const id of ["f3", "publish", "f4", "end"])
    await expect(part(id)).toHaveClass(/pw-todo/);
  for (const id of ["start", "f1", "f2"])
    await expect(part(id)).not.toHaveClass(/pw-/);

  const shape = (id: string) => part(id).locator(".djs-visual > :first-child");
  for (const [theme, accent] of [
    ["dark", "rgb(138, 180, 255)"],
    ["midnight", "rgb(138, 180, 255)"],
    ["light", "rgb(29, 78, 216)"],
  ]) {
    await page.evaluate(
      (name) => (document.documentElement.dataset.theme = name),
      theme,
    );
    await expect(shape("approve")).toHaveCSS("stroke", accent);
  }
  await expect(shape("f3")).toHaveCSS("opacity", "0.25");
  await expect(shape("f2")).toHaveCSS("opacity", "1");

  await expect(
    page
      .getByRole("region", { name: "Process overview" })
      .locator(".sr-only li"),
  ).toHaveText([
    "Draft: Done",
    "Approve: Current step",
    "Publish: Not started",
  ]);
}

test("the run page shows how far the run has come", async ({ page }) => {
  await page.goto(`/runs/${RUN}`);
  await expectMarks(page);
});

test("the task page shows how far its run has come", async ({ page }) => {
  await page.goto(`/tasks/${TASK}`);
  await expectMarks(page);
});
