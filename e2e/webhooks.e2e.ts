import { expect, test, type Page, type Route } from "./stubbed";

// The webhooks page and the webhook settings of the process editor, with the engine stubbed.
test.use({ trace: "off", viewport: { width: 1400, height: 1000 } });

const FINANCE = {
  name: "finance",
  description: "Ledger",
  url: "https://example.org/hook",
  process: null as string | null,
  bearer: { value: null } as { value: string | null } | null,
  headers: [{ name: "x-key", value: null as string | null, secret: true }],
  query: [] as unknown[],
  used_by: ["Draft"],
};
const VERSION = {
  id: "d1",
  name: "Draft",
  version: 1,
  bundle_hash: "a".repeat(64),
  start_kind: "group",
  start_ref: "team",
  participants: { team: "group" },
  start_form: null,
  candidates: {},
};
const XML = `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:pw="https://prozesswerk.example/ns">
  <process id="draft" name="Draft">
    <extensionElements>
      <pw:participants><pw:participant name="team" group="Finance"/></pw:participants>
      <pw:startRule kind="group" ref="team"/>
      <pw:webhook name="finance" events="RunStarted StepCompleted::write"/>
    </extensionElements>
    <startEvent id="start"/>
    <sequenceFlow id="a" sourceRef="start" targetRef="write"/>
    <userTask id="write" name="Write"><extensionElements><pw:actor source="participant" ref="team"/></extensionElements></userTask>
    <sequenceFlow id="b" sourceRef="write" targetRef="check"/>
    <userTask id="check" name="Check"><extensionElements><pw:actor source="participant" ref="team"/></extensionElements></userTask>
    <sequenceFlow id="c" sourceRef="check" targetRef="end"/>
    <endEvent id="end"/>
  </process>
</definitions>`;

async function stubEngine(
  page: Page,
  { off = false, groups = ["Designers"] } = {},
) {
  const engine = {
    webhooks: [
      structuredClone(FINANCE),
      { ...structuredClone(FINANCE), name: "ledger", used_by: [] },
      {
        ...structuredClone(FINANCE),
        name: "private",
        process: "Other",
        used_by: [],
      },
    ],
    saved: [] as { url: string; body: Record<string, unknown> }[],
    deleted: [] as string[],
    deployed: "",
  };
  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace("/api/v1", "");
    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    const list = (items: unknown[]) => json({ items, next_cursor: null });
    if (path === "/auth/me")
      return json({
        id: "u1",
        display_name: "Dee",
        email: null,
        groups,
        is_admin: false,
      });
    if (path.startsWith("/webhook") && off)
      return json({ type: "about:blank" }, 404);
    if (path === "/webhooks") return list(engine.webhooks);
    if (path === "/webhook-declarations")
      return list([
        { process: "Draft", name: "finance", events: [], status: "bound" },
        { process: "Draft", name: "archive", events: [], status: "unbound" },
        { process: "Draft", name: "private", events: [], status: "unbound" },
      ]);
    if (path.startsWith("/webhooks/")) {
      const name = path.slice("/webhooks/".length);
      if (request.method() === "DELETE") {
        engine.deleted.push(name);
        engine.webhooks = engine.webhooks.filter((w) => w.name !== name);
        return route.fulfill({ status: 204 });
      }
      const body = request.postDataJSON();
      engine.saved.push({ url: path + url.search, body });
      const create = url.searchParams.has("create");
      const view = { ...body, name, used_by: [] };
      if (create) engine.webhooks.push(view);
      return json(
        { ...view, secret: create ? "whsec_once" : null },
        create ? 201 : 200,
      );
    }
    if (path === "/definitions/validate") return route.fulfill({ status: 204 });
    if (path === "/definitions" && request.method() === "POST") {
      engine.deployed = request.postData() ?? "";
      return json({ ...VERSION, version: 2, unbound_webhooks: ["archive"] });
    }
    if (path === "/definitions") return list([VERSION]);
    if (path === "/definitions/d1") return json(VERSION);
    if (path === "/definitions/d1/xml")
      return route.fulfill({ contentType: "application/xml", body: XML });
    return json({ type: "about:blank" }, 404);
  });
  return engine;
}

test("a missing webhook is created, and its signing secret shows once", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/webhooks");
  await expect(
    page.getByText("Draft may not use the webhook private."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Create archive for Draft" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("archive");
  await page.getByLabel("Address").fill("https://example.org/archive");
  await page.getByLabel("Who may use it").selectOption("Draft");
  await page.getByLabel("Send a bearer token").check();
  await page.getByLabel("Token", { exact: true }).fill("token-1");
  await page.getByRole("button", { name: "Add header" }).click();
  const header = page.getByRole("group", { name: "Header 1" });
  await header.getByLabel("Name").fill("x-team");
  await header.getByLabel("Value").fill("books");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByText("whsec_once")).toBeVisible();
  expect(engine.saved).toEqual([
    {
      url: "/webhooks/archive?create=true",
      body: {
        description: "",
        url: "https://example.org/archive",
        process: "Draft",
        bearer: { value: "token-1" },
        headers: [{ name: "x-team", value: "books", secret: false }],
        query: [],
      },
    },
  ]);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("whsec_once")).toBeHidden();
});

test("stored secrets are kept, but not for another host", async ({ page }) => {
  const engine = await stubEngine(page);
  await page.goto("/webhooks");
  await page.getByRole("button", { name: "Change finance" }).click();
  await expect(page.getByText("Changes apply at once to Draft")).toBeVisible();
  await page.getByLabel("Address").fill("https://example.net/hook");
  await expect(page.getByRole("alert")).toContainText("another host or port");
  await page.getByRole("button", { name: "Save" }).click();
  // The browser stops the empty secrets before a request is sent.
  expect(engine.saved).toEqual([]);

  await page.getByLabel("Address").fill("https://example.org/other");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("finance is saved.")).toBeVisible();
  expect(engine.saved[0].body).toMatchObject({
    url: "https://example.org/other",
    bearer: { value: null },
    headers: [{ name: "x-key", value: null, secret: true }],
  });
});

test("deleting names the processes that use the webhook", async ({ page }) => {
  const engine = await stubEngine(page);
  await page.goto("/webhooks");
  await page.getByRole("button", { name: "Delete finance" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Used by Draft");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(
    page.getByRole("button", { name: "Change finance" }),
  ).toBeHidden();
  expect(engine.deleted).toEqual(["finance"]);
});

test("others are refused, and an engine without webhooks says so", async ({
  page,
}) => {
  await stubEngine(page, { groups: [] });
  await page.goto("/webhooks");
  await expect(
    page.getByText("Designers and administrators only."),
  ).toBeVisible();
  await stubEngine(page, { off: true });
  await page.goto("/webhooks");
  await expect(page.getByText("Webhooks are turned off.")).toBeVisible();
});

test("the page fits a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await stubEngine(page);
  await page.goto("/webhooks");
  await page.getByRole("button", { name: "Change finance" }).click();
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test("the editor offers usable webhooks and picks events for a step", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  const choice = page.getByRole("combobox", { name: "Webhook 1", exact: true });
  await expect(choice).toHaveValue("finance", { timeout: 20_000 });
  await expect(choice.locator("option")).toHaveText([
    "Choose a webhook",
    "finance",
    "ledger",
  ]);
  await expect(page.getByText("Sends to example.org.")).toBeVisible();

  // The stored events are shown as chips, and one more event for one step is added.
  await expect(
    page.getByText("StepCompleted · Write", { exact: true }),
  ).toBeVisible();
  const picker = page.getByRole("combobox", { name: "Events", exact: true });
  await picker.fill("Check");
  await page
    .getByRole("option", { name: "StepActivated · Check", exact: true })
    .click();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Deploy" }).click();
  await expect(page.getByText("Events are not sent to archive")).toBeVisible();
  const events = engine.deployed.match(
    /<pw:webhook [^>]*events="([^"]*)"/,
  )?.[1];
  expect(events).toBe("RunStarted StepActivated::check StepCompleted::write");
});

test("select all stores every event, and then no step is picked on its own", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await expect(
    page.getByRole("combobox", { name: "Webhook 1", exact: true }),
  ).toHaveValue("finance", { timeout: 20_000 });

  const picker = page.getByRole("combobox", { name: "Events", exact: true });
  await picker.click();
  await page.locator(".select-all").first().click();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Deploy" }).click();
  await expect(page.getByText("Events are not sent to archive")).toBeVisible();
  const events = engine.deployed.match(
    /<pw:webhook [^>]*events="([^"]*)"/,
  )?.[1];
  expect(events).toBe(
    "RunStarted StepActivated TaskCreated TaskSubmitted ActivationClosed StepCompleted EscalationFired RunCompleted RunCancelled RunArchived RunRenamed RunReverted RevertUndone",
  );
});
