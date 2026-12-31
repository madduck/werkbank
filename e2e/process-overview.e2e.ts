import { expect, test, type Page } from "./stubbed";

// The process beside the steps of a run. The engine is stubbed; the diagram is the real bpmn-js.
const RUN = "0b6f2c1e-3d4a-4b5c-8d6e-7f8091a2b3c4";
const DEFINITION = "5e1d7a2b-9c3f-4e8a-b6d0-1a2b3c4d5e6f";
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

const node = (tag: string, id: string, rest = "") =>
  `<bpmn:${tag} id="${id}" ${rest}/>`;
const FLOWS = [
  ["start", "draft"],
  ["draft", "split"],
  ["split", "legal"],
  ["split", "tech"],
  ["legal", "join"],
  ["tech", "join"],
  ["join", "approve"],
  ["approve", "ok"],
  ["ok", "publish"],
  ["ok", "draft"],
  ["publish", "end"],
  ["timer", "late"],
];
/** Parallel steps, a way back and a due date. */
const BRANCHED = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="urn:test">
  <bpmn:process id="p" isExecutable="false">
    ${node("startEvent", "start", 'name="Requested"')}
    ${["draft", "legal", "tech", "approve", "publish"].map((id) => node("userTask", id, `name="${id}"`)).join("")}
    ${node("parallelGateway", "split")}${node("parallelGateway", "join")}
    ${node("exclusiveGateway", "ok", 'name="Approved?"')}
    <bpmn:boundaryEvent id="timer" attachedToRef="approve"><bpmn:timerEventDefinition/></bpmn:boundaryEvent>
    ${node("endEvent", "end", 'name="Published"')}${node("endEvent", "late", 'name="Expired"')}
    ${FLOWS.map(([from, to]) => node("sequenceFlow", `${from}-${to}`, `sourceRef="${from}" targetRef="${to}"`)).join("")}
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

/** The process that the engine answers with. */
let xml = XML;

test.use({ timezoneId: "UTC" });

test.beforeEach(async ({ page }) => {
  xml = XML;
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
      return route.fulfill({ body: xml, contentType: "application/xml" });
    if (path === `/runs/${RUN}`) return json(run);
    if (path === `/runs/${RUN}/activations`) return json(progress);
    if (path === "/tasks") return json({ items: [], next_cursor: null });
    if (path === `/runs/${RUN}/deliverables`)
      return route.fulfill({ status: 404, json: {} });
    return route.fulfill({ status: 404, json: {} });
  });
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
}

const part = (page: Page, id: string) =>
  page.locator(`.process-overview [data-element-id="${id}"]`);
const boxOf = async (page: Page, id: string) =>
  (await part(page, id).locator(".djs-visual").first().boundingBox())!;
const drawn = (page: Page) =>
  expect(page.locator(".process-overview .djs-container[inert]")).toBeVisible();

test("the process runs downwards beside the steps, and stays in view", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto(`/runs/${RUN}`);
  await drawn(page);
  await expect(page.locator("summary", { hasText: "Process" })).toBeHidden();
  const order = ["start", "draft", "approve", "publish", "end"];
  const boxes = await Promise.all(order.map((id) => boxOf(page, id)));
  const middle = (b: (typeof boxes)[0]) => b.x + b.width / 2;
  for (const [i, box] of boxes.entries()) {
    expect(Math.abs(middle(box) - middle(boxes[0]))).toBeLessThan(2);
    if (i) expect(box.y).toBeGreaterThan(boxes[i - 1].y + boxes[i - 1].height);
  }
  const steps = (await page
    .getByRole("region", { name: "Steps" })
    .boundingBox())!;
  const canvas = (await page.locator(".process-overview").boundingBox())!;
  expect(canvas.x).toBeGreaterThanOrEqual(steps.x + steps.width);
  // The licence of bpmn-js: the logo stays visible and nothing overlaps it.
  const logo = (await page.locator(".bjs-powered-by").boundingBox())!;
  expect(logo.y).toBeGreaterThanOrEqual(boxes[4].y + boxes[4].height);
  expect(logo.y + logo.height).toBeLessThanOrEqual(canvas.y + canvas.height);
});

test("a drag or the wheel does not move the process", async ({ page }) => {
  await page.goto(`/runs/${RUN}`);
  await drawn(page);
  const canvas = (await page.locator(".process-overview").boundingBox())!;
  const before = await boxOf(page, "draft");
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + 60);
  await page.mouse.down();
  await page.mouse.move(canvas.x + canvas.width / 2 + 80, canvas.y + 90);
  await page.mouse.up();
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -200);
  await page.keyboard.up("Control");
  expect(await boxOf(page, "draft")).toEqual(before);
});

test("on a narrow screen, the process is folded above the steps", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`/runs/${RUN}`);
  const overview = page.locator("summary", { hasText: "Process overview" });
  await expect(overview).toBeVisible();
  await expect(page.locator(".process-overview")).toBeHidden();
  await overview.click();
  await drawn(page);
  expect((await boxOf(page, "publish")).y).toBeGreaterThan(
    (await boxOf(page, "draft")).y,
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});

test("branches, a way back and a due date are drawn downwards too", async ({
  page,
}) => {
  xml = BRANCHED;
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto(`/runs/${RUN}`);
  await drawn(page);
  const box = (id: string) => boxOf(page, id);
  const [draft, legal, tech, approve, timer, publish] = await Promise.all(
    ["draft", "legal", "tech", "approve", "timer", "publish"].map(box),
  );
  expect(Math.abs(legal.y - tech.y)).toBeLessThan(2);
  expect(tech.x).toBeGreaterThan(legal.x + legal.width);
  expect(legal.y).toBeGreaterThan(draft.y + draft.height);
  expect(publish.y).toBeGreaterThan(approve.y + approve.height);
  // The timer sits on the edge of its step.
  const edge = approve.x + approve.width;
  expect(timer.x).toBeLessThan(edge);
  expect(timer.x + timer.width).toBeGreaterThan(edge);
  // The process is longer than the window. The step that the run is at shows, and the page did not move.
  await expect(part(page, "approve")).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("the process shows how far the run has come", async ({ page }) => {
  await page.goto(`/runs/${RUN}`);
  await expectMarks(page);
});
