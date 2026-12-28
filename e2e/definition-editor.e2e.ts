import { readFileSync } from "node:fs";
import { expect, test, type Page, type Route } from "./stubbed";
import { ignoreStoredLanguage } from "./live-account";

// The process editor. Most tests stub the engine. The live test has the real engine check what the
// real modeler writes, and deploys nothing.
const PASSWORD_FILE = process.env.PROZESSWERK_DEV_PASSWORD_FILE;
test.use({ trace: "off", viewport: { width: 1400, height: 1000 } });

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
const JANE = {
  provider: "local",
  subject: "jane",
  display_name: "Jane",
  is_active: true,
};
const BEN = {
  provider: "local",
  subject: "ben",
  display_name: "Ben",
  is_active: true,
};
// Jane is in two groups. Finance comes first in the directory, so she is listed under Finance only.
const DIRECTORY = {
  people: [JANE, BEN],
  groups: [
    { name: "Finance", members: [JANE, BEN] },
    { name: "Sales", members: [JANE] },
  ],
};
const XML = `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:pw="https://prozesswerk.example/ns">
  <process id="draft" name="Draft">
    <extensionElements>
      <pw:participants><pw:participant name="team" group="Finance"/></pw:participants>
      <pw:startRule kind="group" ref="team"/>
    </extensionElements>
    <startEvent id="start"/>
    <sequenceFlow id="a" sourceRef="start" targetRef="write"/>
    <userTask id="write" name="Write">
      <extensionElements>
        <pw:actor source="participant" ref="team"/>
        <pw:proxy/>
      </extensionElements>
    </userTask>
    <sequenceFlow id="b" sourceRef="write" targetRef="end"/>
    <endEvent id="end"/>
  </process>
</definitions>`;

/** The stored process with a people list, which names a member on another provider. */
const PEOPLE_XML = `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:pw="https://prozesswerk.example/ns">
  <process id="draft" name="Draft">
    <extensionElements>
      <pw:participants><pw:participant name="party"><pw:member person="jane"/><pw:member person="ben" provider="oidc:https://example.org"/></pw:participant></pw:participants>
      <pw:startRule kind="people" ref="party"/>
    </extensionElements>
    <startEvent id="start"/>
    <sequenceFlow id="a" sourceRef="start" targetRef="write"/>
    <userTask id="write" name="Write">
      <extensionElements>
        <pw:actor source="participant" ref="party"/>
        <pw:proxy/>
      </extensionElements>
    </userTask>
    <sequenceFlow id="b" sourceRef="write" targetRef="end"/>
    <endEvent id="end"/>
  </process>
</definitions>`;

/** The stored process with the participant named by an actor, a deliverable and a form, and the start rule. */
const REFERENCES_XML = `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:pw="https://prozesswerk.example/ns">
  <process id="draft" name="Draft">
    <extensionElements>
      <pw:participants><pw:participant name="team" group="Finance"/></pw:participants>
      <pw:startRule kind="group" ref="team"/>
    </extensionElements>
    <startEvent id="start"/>
    <sequenceFlow id="a" sourceRef="start" targetRef="write"/>
    <userTask id="write" name="Write">
      <extensionElements>
        <pw:actor source="participant" ref="team"/>
        <pw:deliverable recipient="team"/>
        <pw:form>{"type":"object","properties":{"who":{"type":"array","items":{"type":"string"},"x-pw-people":"team"}}}</pw:form>
        <pw:proxy/>
      </extensionElements>
    </userTask>
    <sequenceFlow id="b" sourceRef="write" targetRef="end"/>
    <endEvent id="end"/>
  </process>
</definitions>`;

/** A process with one participant row that has no attributes, as a blank row is written. */
const BLANK_ROW_XML = `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:pw="https://prozesswerk.example/ns">
  <process id="draft" name="Draft">
    <extensionElements>
      <pw:participants><pw:participant/></pw:participants>
    </extensionElements>
    <startEvent id="start"/>
    <sequenceFlow id="a" sourceRef="start" targetRef="end"/>
    <endEvent id="end"/>
  </process>
</definitions>`;

interface Upload {
  base: string | null;
  key: string | null;
  xml: string;
}
interface Refusal {
  status: number;
  problem: string;
  element_id?: string;
}

/** Answers as the engine, with one stored process. `refusal` makes it refuse every upload. */
async function stubEngine(page: Page, groups = ["Designers"], xml = XML) {
  const engine = {
    deployed: [] as Upload[],
    refusal: null as Refusal | null,
  };
  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    const path = pathname.replace("/api/v1", "");
    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    if (path === "/auth/me")
      return json({
        id: "u1",
        display_name: "Dee",
        email: null,
        groups,
        is_admin: false,
      });
    if (request.method() === "POST" && path.startsWith("/definitions")) {
      if (engine.refusal) {
        const { status, problem, ...rest } = engine.refusal;
        const type = `https://prozesswerk.example/problems/${problem}`;
        return json({ type, ...rest }, status);
      }
      if (path.endsWith("/validate")) return route.fulfill({ status: 204 });
      engine.deployed.push({
        base: searchParams.get("base"),
        key: request.headers()["idempotency-key"] ?? null,
        xml: request.postData() ?? "",
      });
      return json({ ...VERSION, version: 2 });
    }
    if (path === "/directory") return json(DIRECTORY);
    if (path === "/definitions")
      return json({ items: [VERSION], next_cursor: null });
    if (path === "/definitions/d1") return json(VERSION);
    if (path === "/definitions/d1/xml")
      return route.fulfill({ contentType: "application/xml", body: xml });
    return json({ type: "about:blank" }, 404);
  });
  return engine;
}

/** Opens a people list's members and selects everyone in a group with the header's own control. */
async function selectGroup(page: Page, members: string, group: string) {
  await page.getByRole("combobox", { name: members, exact: true }).click();
  await page
    .locator("ul.options li.group-header", { hasText: group })
    .getByRole("button", { name: "Select all" })
    .click();
}

const step = (page: Page, id: string) =>
  page.locator(`.djs-shape[data-element-id="${id}"]`);
const ready = (page: Page) =>
  expect(page.getByText("This definition can be deployed.")).toBeVisible({
    timeout: 20_000,
  });

/** Types a value and leaves the field, which is when the editor takes it over. */
async function enter(page: Page, label: string, value: string) {
  const field = page.getByLabel(label, { exact: true });
  await field.fill(value);
  await field.blur();
}

test("a new process is filled in, drawn and deployed", async ({ page }) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/new");
  await ready(page);
  await expect(page.locator(".djs-connection")).toHaveCount(2);

  await enter(page, "Name", "Purchase");
  await enter(page, "Process time zone", "Europe/Berlin");
  await page.getByRole("button", { name: "Add participant" }).click();
  await enter(page, "Name of participant 1", "team");
  await enter(page, "Person or group of participant 1", "Group: Finance");
  await page.getByLabel("Who may start it").selectOption("team");

  await step(page, "first_step").click();
  await page
    .getByLabel("Who does it")
    .selectOption({ label: "Participant team" });
  await page.getByLabel("When it is finished").selectOption("Quorum:all");
  await page.getByRole("button", { name: "Edit form…" }).click();
  await page.getByRole("button", { name: "JSON Schema" }).click();
  await page
    .getByLabel("JSON Schema")
    .fill(
      '{"type":"object","properties":{"note":{"type":"string","maxLength":9}}}',
    );
  await page.getByRole("button", { name: "Apply" }).click();
  await page.getByRole("button", { name: "Add deliverable" }).click();
  await page.getByLabel("Field of deliverable 1").selectOption("note");
  await page.getByLabel("Recipient of deliverable 1").selectOption("starter");
  await page.getByRole("button", { name: "Edit form…" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Field name")).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Remove" })).toBeDisabled();
  await dialog.getByRole("button", { name: "JSON Schema" }).click();
  await dialog.getByLabel("JSON Schema").clear();
  await expect(dialog.getByRole("alert")).toContainText("note");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Deploy" }).click();

  await expect(page).toHaveURL(/\/definitions$/);
  expect(engine.deployed).toHaveLength(1);
  const { base, key, xml } = engine.deployed[0];
  expect(base).toBe("none");
  expect(key).toBeTruthy();
  for (const part of [
    'name="Purchase"',
    'pw:timeZone="Europe/Berlin"',
    '<pw:participant name="team" group="Finance" />',
    '<pw:startRule kind="group" ref="team" />',
    '<pw:actor source="participant" ref="team" />',
    '<pw:quorum expr="all" />',
    '<pw:deliverable field="note" recipient="starter" />',
    "maxLength",
    "BPMNEdge",
  ])
    expect(xml).toContain(part);
});

test("preview edits stay local until Apply", async ({ page }) => {
  await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await step(page, "write").click();
  const open = page.getByRole("button", { name: "Edit form…" });
  await open.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "JSON Schema" }).click();
  const source = dialog.getByLabel("JSON Schema");
  await source.fill("{");
  await expect(dialog.getByRole("button", { name: "Apply" })).toBeDisabled();
  await source.fill(
    '{"type":"object","properties":{"nested":{"type":"object"}}}',
  );
  await expect(dialog.getByRole("alert")).toContainText("nested");
  await expect(dialog.getByRole("button", { name: "Designer" })).toBeDisabled();
  await source.fill(
    '{"type":"object","properties":{"ok":{"type":"boolean","default":false}}}',
  );
  await dialog.getByRole("button", { name: "Designer" }).click();
  await dialog
    .getByLabel("Description", { exact: true })
    .fill("Check the decision.");
  await dialog.getByRole("button", { name: "JSON Schema" }).click();
  expect(JSON.parse(await source.inputValue()).properties.ok).toEqual({
    type: "boolean",
    default: false,
    description: "Check the decision.",
  });
  await dialog.getByLabel("ok").check();
  await dialog.getByRole("button", { name: "Reset preview" }).click();
  await expect(dialog.getByLabel("ok")).not.toBeChecked();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await open.click();
  await dialog.getByRole("button", { name: "JSON Schema" }).click();
  await expect(source).toHaveValue("");
});

for (const theme of ["dark", "light", "midnight"]) {
  test(`design a form and undo it in ${theme}`, async ({ page }) => {
    await stubEngine(page);
    await page.addInitScript(
      (id) => localStorage.setItem("werkbank-theme", id),
      theme,
    );
    await page.goto("/definitions/d1/edit");
    await ready(page);
    await step(page, "write").click();
    if (theme === "midnight")
      await page.setViewportSize({ width: 360, height: 800 });
    const open = page.getByRole("button", { name: "Edit form…" });
    await open.click();
    const dialog = page.getByRole("dialog");
    const button = (name: string) =>
      dialog.getByRole("button", { name, exact: true });
    const preview = dialog.getByRole("region", { name: "Preview" });
    await button("Add field").click();
    await enter(page, "Field name", "reviewers");
    await dialog.getByLabel("Required", { exact: true }).check();
    await dialog.getByLabel("Field type").selectOption("people");
    await button("Add field").click();
    await dialog.getByLabel("Field type").selectOption("person");
    await preview.getByLabel(/reviewers/).selectOption({ label: "Alex" });
    await expect(
      preview.getByLabel("field2").getByRole("option", { name: "Alex" }),
    ).toHaveCount(1);
    await button("Duplicate").click();
    await button("Move up").click();
    await button("Remove").click();
    await button("Add field").click();
    await dialog.getByLabel("Field type").selectOption("date");
    const suggestion = dialog.getByLabel("Suggested date");
    const date = preview.getByLabel("field3");
    await suggestion.selectOption("fixed");
    await dialog.getByLabel("Fixed date", { exact: true }).fill("2028-02-29");
    await expect(date).toHaveValue("2028-02-29");
    await suggestion.selectOption("days_before_deadline");
    await preview.getByLabel("Sample due date").fill("2028-03-01");
    await dialog.getByLabel("Calendar days").fill("1");
    await expect(date).toHaveValue("2028-02-29");
    await expect(button("Apply")).toBeDisabled();
    await suggestion.selectOption("days_from_activation");
    await preview.getByLabel("Sample step start").fill("2026-03-26");
    await dialog.getByLabel("Calendar days").fill("5");
    await expect(date).toHaveValue("2026-03-31");
    await suggestion.selectOption("next_weekday");
    await expect(date).toHaveValue("2026-04-02");
    await dialog.getByLabel("Ask for").selectOption("both");
    await dialog.getByLabel("Suggested time").fill("09:30");
    const both = preview.getByRole("group", { name: "field3" });
    await expect(both.getByLabel("Date")).toHaveValue("2026-04-02");
    await expect(both.getByLabel("Time", { exact: true })).toHaveValue("09:30");
    await dialog.getByLabel("Ask for").selectOption("time");
    await expect(preview.getByLabel("field3")).toHaveValue("09:30");
    await dialog.getByLabel("Ask for").selectOption("date");
    await expect(suggestion).toHaveValue("none");
    await suggestion.selectOption("next_weekday");
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await button("JSON Schema").click();
    const schema = JSON.parse(
      await dialog.getByLabel("JSON Schema").inputValue(),
    );
    expect(Object.keys(schema.properties)).toEqual([
      "reviewers",
      "field2",
      "field3",
    ]);
    expect(schema.required).toEqual(["reviewers"]);
    expect(schema.properties.field3["x-pw-default-date"]).toEqual({
      next_weekday: "thursday",
    });
    expect(schema.properties.field2["x-pw-person"]).toBe("reviewers");
    await button("Apply").click();
    await page.getByRole("button", { name: "Undo" }).click();
    await open.click();
    await expect(preview.getByText("No fields yet.")).toBeVisible();
  });
}

/** Opens the form of the step and adds one text field to it. */
async function addField(page: Page) {
  await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await step(page, "write").click();
  await page.getByRole("button", { name: "Edit form…" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Add field" }).click();
  return dialog;
}

test("a field is fixed to its default and put in Internals", async ({
  page,
}) => {
  const dialog = await addField(page);
  const readOnly = dialog.getByLabel("Read-only: always the default value");
  const internal = dialog.getByLabel("Put in the Internals section");
  await expect(readOnly).toBeDisabled();
  await internal.check();
  await dialog.getByLabel("Field type").selectOption("integer");
  await expect(internal).toBeChecked();
  await dialog.getByRole("spinbutton", { name: "Default value" }).fill("4");
  await dialog.getByRole("spinbutton", { name: "Default value" }).blur();
  await readOnly.check();

  const section = dialog.getByRole("region", { name: "Preview" });
  const field = section.getByLabel("field1");
  await expect(field).toBeHidden();
  await section.getByText("Internals", { exact: true }).click();
  await expect(field).toBeDisabled();
  await expect(field).toHaveValue("4");
});

test("a default that does not fit is explained, and the designer stays open", async ({
  page,
}) => {
  const dialog = await addField(page);
  const error = dialog.getByRole("alert");
  const apply = dialog.getByRole("button", { name: "Apply" });
  const text = dialog.getByRole("textbox", { name: "Default value" });
  const type = dialog.getByLabel("Field type");
  const length = dialog.getByLabel("Maximum length");

  await text.fill("x".repeat(256));
  await expect(error).toContainText("The default does not fit");
  await expect(text).toHaveAttribute("aria-invalid", "true");
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await apply.click();
  await expect(dialog).toBeVisible();
  await text.fill("abcdef");
  await expect(error).toHaveCount(0);

  // A limit that waits for the default is taken over once the default fits.
  await length.fill("3");
  await length.blur();
  await expect(error).toBeVisible();
  await dialog.getByLabel("Label", { exact: true }).fill("Code");
  await expect(error).toBeVisible();
  await text.fill("abc");
  await expect(error).toHaveCount(0);
  await expect(length).toHaveValue("3");

  await type.selectOption("select");
  const choice = dialog.getByRole("combobox", { name: "Default value" });
  await choice.selectOption("Option 1");
  await dialog.getByLabel("Choices (one per line)").fill("A\nOption 2");
  await expect(error).toBeVisible();
  await choice.selectOption("A");
  await expect(error).toHaveCount(0);

  await type.selectOption("number");
  const number = dialog.getByRole("spinbutton", { name: "Default value" });
  const maximum = dialog.getByLabel("Maximum", { exact: true });
  await number.fill("5");
  await maximum.fill("3");
  await maximum.blur();
  await expect(error).toBeVisible();
  await maximum.fill("6");
  await maximum.blur();
  await expect(error).toHaveCount(0);

  await dialog.getByRole("button", { name: "JSON Schema" }).click();
  const source = await dialog.getByLabel("JSON Schema").inputValue();
  expect(JSON.parse(source).properties.field1).toEqual({
    title: "Code",
    type: "number",
    default: 5,
    maximum: 6,
  });
});

test("a step gets a due date, which one undo takes back", async ({ page }) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await step(page, "write").click();
  const timer = page.locator('.djs-shape[data-element-id^="Event_"]');
  const due = page.getByLabel("Due date", { exact: true });
  await expect(due).toHaveValue("");

  await due.selectOption("after");
  await expect(timer).toHaveCount(1);
  await expect(page.getByText("Set the time zone in Process.")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(timer).toHaveCount(0);
  await expect(due).toHaveValue("");

  await due.selectOption("after");
  await enter(page, "Time until it is due", "36");
  await page.getByLabel("Unit").selectOption("hours");
  // Exact hours need no time zone.
  await expect(page.getByText("Set the time zone in Process.")).toHaveCount(0);

  // The timer stands for its step, and nothing can follow it.
  await timer.click();
  await expect(page.getByLabel("Unit")).toHaveValue("hours");
  await expect(page.locator('[data-action="delete"]')).toBeVisible();
  await expect(page.locator('[data-action^="append"]')).toHaveCount(0);

  // A form can now suggest a date before the due date.
  await page.getByRole("button", { name: "Edit form…" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Add field" }).click();
  await dialog.getByLabel("Field type").selectOption("date");
  await dialog
    .getByLabel("Suggested date")
    .selectOption({ label: "Days before the due date" });
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect(dialog).toBeHidden();

  await due.selectOption("at");
  await enter(page, "Due at", "2026-02-28T10:30");
  await page.getByRole("button", { name: "Deploy" }).click();
  await expect(page).toHaveURL(/\/definitions$/);
  const { xml } = engine.deployed[0];
  expect(xml).toMatch(
    /<boundaryEvent id="\w+" cancelActivity="false" attachedToRef="write">/,
  );
  expect(xml).toMatch(/<timeDate[^>]*>2026-02-28T10:30<\/timeDate>/);
  expect(xml).not.toContain("timeDuration");
  expect(xml).toContain('"days_before_deadline"');
});

test("a step goes to others and then ends, which one undo takes back", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await step(page, "write").click();
  await page.getByLabel("Due date", { exact: true }).selectOption("after");
  await page.getByLabel("Unit").selectOption("hours");
  await enter(page, "Time until it is due", "36");
  const after = page.getByRole("group", { name: "When the time passes" });
  await expect(after).toContainText("Nothing happens by itself.");

  await after.getByRole("button", { name: "Give it to others…" }).click();
  await after
    .getByLabel("Give the step to")
    .selectOption({ label: "Whoever started the run" });
  // Days need a time zone, also here.
  await expect(page.getByText("Set the time zone in Process.")).toBeVisible();
  await after.getByLabel("Unit").selectOption("hours");
  await expect(page.getByText("Set the time zone in Process.")).toHaveCount(0);

  // The clock gets an arrow to an end of its own, and loses both again.
  const flows = page.locator(".djs-connection");
  const before = await flows.count();
  const ends = after.getByLabel("End the step");
  await ends.check();
  await expect(flows).toHaveCount(before + 1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(flows).toHaveCount(before);
  await expect(ends).not.toBeChecked();
  await ends.check();
  await ends.uncheck();
  await expect(flows).toHaveCount(before);
  await ends.check();

  // The panel still shows the step, and its clock can lead elsewhere.
  await page
    .locator('.djs-shape[data-element-id^="Event_"]')
    .filter({ hasNot: page.locator("text") })
    .last()
    .click();
  await expect(ends).toBeChecked();
  await expect(page.locator('[data-action="connect"]')).toBeVisible();

  await page.getByRole("button", { name: "Deploy" }).click();
  await expect(page).toHaveURL(/\/definitions$/);
  const { xml } = engine.deployed[0];
  expect(xml).toMatch(
    /<pw:escalation>\s*<pw:assign source="starter" within="PT2H" \/>\s*<\/pw:escalation>/,
  );
  expect(xml).toMatch(/<boundaryEvent id="(\w+)" attachedToRef="write">/);
  expect(xml).toContain('name="Not done in time"');
});

test("a step that becomes a vote closes at its due date instead", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await step(page, "write").click();
  await page.getByLabel("Due date", { exact: true }).selectOption("after");
  await page.getByLabel("Unit").selectOption("hours");
  await page.getByRole("button", { name: "Give it to others…" }).click();
  await page.getByLabel("End the step").check();
  await page.getByLabel("When it is finished").selectOption("Quorum:majority");
  await expect(page.getByLabel("Close the vote")).toBeChecked();
  await expect(page.getByLabel("Give the step to")).toHaveCount(0);
  await page.getByRole("button", { name: "Deploy" }).click();
  await expect(page).toHaveURL(/\/definitions$/);
  const { xml } = engine.deployed[0];
  expect(xml).not.toContain("pw:escalation");
  expect(xml).not.toContain('cancelActivity="false"');
  expect(xml).not.toContain("Not done in time");
  expect(xml).toMatch(/pw:outcome="ok"/);
  expect(xml).toMatch(/pw:outcome="veto"/);
});

test("a new due date closes a vote, unless it should only show", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await step(page, "write").click();
  await page.getByLabel("When it is finished").selectOption("Quorum:majority");
  const flows = page.locator(".djs-connection");
  const before = await flows.count();
  const due = page.getByLabel("Due date", { exact: true });
  await due.selectOption("after");
  const closes = page.getByLabel("Close the vote");
  await expect(closes).toBeChecked();
  // Both results get a path, in the same edit.
  await expect(flows).toHaveCount(before + 2);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(due).toHaveValue("");
  await expect(flows).toHaveCount(before);

  await due.selectOption("after");
  await page.getByLabel("Unit").selectOption("hours");
  await closes.uncheck();
  await expect(page.getByText("Nothing happens by itself.")).toBeVisible();
  await page.getByRole("button", { name: "Deploy" }).click();
  await expect(page).toHaveURL(/\/definitions$/);
  expect(engine.deployed[0].xml).toContain('cancelActivity="false"');
});

test("a step can need a majority or a number of people", async ({ page }) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await step(page, "write").click();
  const rule = page.getByLabel("When it is finished");
  await rule.selectOption("Quorum:majority");
  await expect(page.getByLabel("How many people")).toHaveCount(0);
  await rule.selectOption("Quorum:percent");
  await expect(
    page.getByRole("spinbutton", { name: "Percentage" }),
  ).toHaveValue("50");
  await rule.selectOption("Completion:count");
  await enter(page, "How many people", "3");
  await page.getByRole("button", { name: "Deploy" }).click();
  await expect(page).toHaveURL(/\/definitions$/);
  expect(engine.deployed[0].xml).toContain('<pw:completion expr="count(3)" />');
  expect(engine.deployed[0].xml).not.toContain("pw:quorum");
});

test("a step that may be blocked gets both paths, which one undo takes back", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await step(page, "write").click();
  const allow = page.getByLabel("People may block this step");
  await expect(allow).toHaveCount(0);
  await page.getByLabel("When it is finished").selectOption("Quorum:all");
  await allow.check();
  await expect(page.locator(".djs-connection")).toHaveCount(4);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(allow).not.toBeChecked();
  await expect(page.locator(".djs-connection")).toHaveCount(2);

  await allow.check();
  await page.locator(".djs-connection").last().click({ force: true });
  await expect(page.getByLabel("Take this path")).toHaveValue("veto");
  await page.getByRole("button", { name: "Deploy" }).click();
  await expect(page).toHaveURL(/\/definitions$/);
  const { xml } = engine.deployed[0];
  expect(xml).toContain("<pw:veto />");
  expect(xml).toMatch(
    /name="approved" sourceRef="Gateway_\w+" targetRef="end" pw:outcome="ok"/,
  );
  expect(xml).toMatch(
    /name="not approved" sourceRef="Gateway_\w+" targetRef="Event_\w+" pw:outcome="veto"/,
  );
  expect(xml).toMatch(/<endEvent id="Event_\w+" name="Rejected">/);
});

test("a vote can be abstained from and closed by a person", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await step(page, "write").click();
  await page.getByLabel("When it is finished").selectOption("Quorum:majority");
  const closes = page.getByLabel("Who closes the vote");
  await closes.selectOption({ label: "Participant team" });
  await page.getByLabel("People may abstain").check();
  // Both need a path without approval, which is drawn once.
  await expect(page.locator(".djs-connection")).toHaveCount(4);
  await page.locator(".djs-connection").last().click({ force: true });
  await page
    .getByLabel("Take this path")
    .selectOption({ label: "only if there are too few approvals" });

  // A new name of the participant reaches the vote.
  await page
    .locator(".djs-container > svg")
    .click({ position: { x: 5, y: 5 } });
  await enter(page, "Name of participant 1", "crew");
  await step(page, "write").click();
  await expect(closes).toHaveValue(/"crew"/);
  await page.getByRole("button", { name: "Deploy" }).click();
  await expect(page).toHaveURL(/\/definitions$/);
  const { xml } = engine.deployed[0];
  expect(xml).toContain('<pw:close source="participant" ref="crew" />');
  expect(xml).toContain("<pw:note />");
  expect(xml).toMatch(/name="too few approvals"[^>]* pw:outcome="expired"/);
});

test("options of a vote go with it", async ({ page }) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await step(page, "write").click();
  const rule = page.getByLabel("When it is finished");
  await rule.selectOption("Quorum:all");
  await page.getByLabel("Who closes the vote").selectOption({ index: 1 });
  await page.getByLabel("People may abstain").check();
  await rule.selectOption("Completion:one");
  await expect(page.getByLabel("Who closes the vote")).toHaveCount(0);
  await page.getByRole("button", { name: "Deploy" }).click();
  await expect(page).toHaveURL(/\/definitions$/);
  expect(engine.deployed[0].xml).not.toMatch(/pw:(close|note|quorum)/);
});

test("a process with a time zone and paths by result opens without a warning", async ({
  page,
}) => {
  const paths = `<sequenceFlow id="b" sourceRef="write" targetRef="g"/>
    <exclusiveGateway id="g"/>
    <sequenceFlow id="yes" sourceRef="g" targetRef="end" pw:outcome="ok"/>
    <sequenceFlow id="no" sourceRef="g" targetRef="write" pw:outcome="veto"/>`;
  const engine = await stubEngine(
    page,
    ["Designers"],
    XML.replace("<process ", '<process pw:timeZone="Europe/Berlin" ').replace(
      '<sequenceFlow id="b" sourceRef="write" targetRef="end"/>',
      paths,
    ),
  );
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await expect(page.getByLabel("Process time zone")).toHaveValue(
    "Europe/Berlin",
  );
  await expect(page.getByText(/could not be read/)).toHaveCount(0);
  await step(page, "write").click();
  await enter(page, "Name", "Write it");
  await page.getByRole("button", { name: "Deploy" }).click();
  await expect(page).toHaveURL(/\/definitions$/);
  const { xml } = engine.deployed[0];
  expect(xml).toContain('pw:timeZone="Europe/Berlin"');
  expect(xml).toMatch(/targetRef="write" pw:outcome="veto"/);
});

test("a due date from a file is shown, also when it combines units", async ({
  page,
}) => {
  const timer = `<boundaryEvent id="late" attachedToRef="write" cancelActivity="false">
      <timerEventDefinition><timeDuration>P1DT4H</timeDuration></timerEventDefinition>
    </boundaryEvent><endEvent id="end"/>`;
  const engine = await stubEngine(
    page,
    ["Designers"],
    XML.replace('<endEvent id="end"/>', timer),
  );
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await step(page, "write").click();
  await expect(page.getByLabel(/^Duration/)).toHaveValue("P1DT4H");
  await enter(page, "Name", "Write it");
  await page.getByRole("button", { name: "Deploy" }).click();
  await expect(page).toHaveURL(/\/definitions$/);
  expect(engine.deployed[0].xml).toContain("P1DT4H");
});

test("a participant is picked from the directory, and other text is refused", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/new");
  await ready(page);
  await enter(page, "Name", "Purchase");
  await page.getByRole("button", { name: "Add participant" }).click();
  await enter(page, "Name of participant 1", "buyer");
  await enter(page, "Person or group of participant 1", "Nobody");
  await expect(
    page.getByText("Choose a person or group from the list."),
  ).toBeVisible();
  await page.getByLabel("Kind of participant 1").selectOption("people");
  await page.getByLabel("Kind of participant 1").selectOption("choice");
  await expect(
    page.getByText("Choose a person or group from the list."),
  ).toHaveCount(0);
  await enter(page, "Person or group of participant 1", "Jane (jane)");
  await expect(
    page.getByText("Choose a person or group from the list."),
  ).toHaveCount(0);
  await page.getByLabel("Who may start it").selectOption("buyer");
  await page.getByRole("button", { name: "Deploy" }).click();

  await expect(page).toHaveURL(/\/definitions$/);
  const { xml } = engine.deployed[0];
  expect(xml).toContain('<pw:participant name="buyer" person="jane" />');
  expect(xml).not.toContain("provider=");
});

test("a new participant is written without a group attribute until it is picked", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/new");
  await ready(page);
  await enter(page, "Name", "Purchase");
  await page.getByRole("button", { name: "Add participant" }).click();
  await enter(page, "Name of participant 1", "buyer");
  await page.getByLabel("Who may start it").selectOption("buyer");
  await page.getByRole("button", { name: "Deploy" }).click();

  await expect(page).toHaveURL(/\/definitions$/);
  const { xml } = engine.deployed[0];
  expect(xml).toContain('<pw:participant name="buyer" />');
  expect(xml).not.toContain("group=");
});

test("a row keeps its kind when an earlier row is removed", async ({
  page,
}) => {
  await stubEngine(page);
  await page.goto("/definitions/new");
  await ready(page);
  await enter(page, "Name", "Purchase");
  await page.getByRole("button", { name: "Add participant" }).click();
  await enter(page, "Name of participant 1", "first");
  await page.getByRole("button", { name: "Add participant" }).click();
  await enter(page, "Name of participant 2", "second");
  await page.getByLabel("Kind of participant 2").selectOption("people");
  await page.getByRole("button", { name: "Remove participant first" }).click();

  await expect(page.getByLabel("Kind of participant 1")).toHaveValue("people");
  await expect(
    page.getByLabel("Name of participant 1", { exact: true }),
  ).toHaveValue("second");
});

test("a people list with no members is the start rule, and says so", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/new");
  await ready(page);
  await enter(page, "Name", "Purchase");
  await page.getByRole("button", { name: "Add participant" }).click();
  await enter(page, "Name of participant 1", "party");
  await page.getByLabel("Kind of participant 1").selectOption("people");
  await page.getByLabel("Who may start it").selectOption("party");
  await expect(page.getByText("Add at least one person.")).toBeVisible();
  await page.getByRole("button", { name: "Deploy" }).click();

  await expect(page).toHaveURL(/\/definitions$/);
  expect(engine.deployed[0].xml).toContain(
    '<pw:startRule kind="people" ref="party" />',
  );
});

test("an empty people list describes its members input with the error", async ({
  page,
}) => {
  await stubEngine(page);
  await page.goto("/definitions/new");
  await ready(page);
  await page.getByRole("button", { name: "Add participant" }).click();
  await enter(page, "Name of participant 1", "party");
  await page.getByLabel("Kind of participant 1").selectOption("people");
  const members = page.getByRole("combobox", {
    name: "Members of participant 1",
    exact: true,
  });
  await expect(members).toHaveAccessibleDescription("Add at least one person.");

  await selectGroup(page, "Members of participant 1", "Finance");
  await expect(members).not.toHaveAttribute("aria-describedby");
});

test("a start rule takes the new kind when its participant changes shape", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/new");
  await ready(page);
  await enter(page, "Name", "Purchase");
  await page.getByRole("button", { name: "Add participant" }).click();
  await enter(page, "Name of participant 1", "buyer");
  await enter(page, "Person or group of participant 1", "Jane (jane)");
  await page.getByLabel("Who may start it").selectOption("buyer");
  await enter(page, "Person or group of participant 1", "Group: Finance");
  await page.getByLabel("Kind of participant 1").selectOption("people");
  await selectGroup(page, "Members of participant 1", "Finance");
  await page.getByRole("button", { name: "Remove Jane (jane)" }).click();
  await page.getByRole("button", { name: "Deploy" }).click();

  await expect(page).toHaveURL(/\/definitions$/);
  expect(engine.deployed[0].xml).toContain(
    '<pw:startRule kind="people" ref="buyer" />',
  );
});

test("a start rule on a person stays a group when the row becomes a group", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/new");
  await ready(page);
  await enter(page, "Name", "Purchase");
  await page.getByRole("button", { name: "Add participant" }).click();
  await enter(page, "Name of participant 1", "buyer");
  await enter(page, "Person or group of participant 1", "Jane (jane)");
  await page.getByLabel("Who may start it").selectOption("buyer");
  await enter(page, "Person or group of participant 1", "Group: Finance");
  await page.getByRole("button", { name: "Deploy" }).click();

  await expect(page).toHaveURL(/\/definitions$/);
  expect(engine.deployed[0].xml).toContain(
    '<pw:startRule kind="group" ref="buyer" />',
  );
});

test("a step can use the start form", async ({ page }) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await step(page, "start").click();
  await page.getByRole("button", { name: "Edit start form…" }).click();
  await page.getByRole("button", { name: "JSON Schema" }).click();
  await page
    .getByLabel("JSON Schema")
    .fill(
      '{"type":"object","required":["who"],"properties":{"who":{"type":"array","maxItems":1,"items":{"type":"string","maxLength":36},"x-pw-people":"team"},"note":{"type":"string","maxLength":9}}}',
    );
  await page.getByRole("button", { name: "Apply" }).click();
  await step(page, "write").click();
  await page
    .getByLabel("Who does it")
    .selectOption({ label: "People named in “who” of Start form" });
  await page.getByLabel("Start form: note").check();
  await page.getByRole("button", { name: "Deploy" }).click();

  await expect(page).toHaveURL(/\/definitions$/);
  const { xml } = engine.deployed[0];
  expect(xml).toContain('<pw:actor source="field" step="start" field="who" />');
  expect(xml).toContain('<pw:input step="start" field="note" />');
});

test("an edit keeps what it does not touch and can be undone", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions");
  await page.getByRole("link", { name: "Edit Draft" }).click();
  await ready(page);
  await expect(page.getByLabel("Name", { exact: true })).toBeDisabled();

  await step(page, "write").click();
  await enter(page, "Button text", "Send");
  await enter(page, "Button text", "Submit");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByLabel("Button text")).toHaveValue("Send");
  await page.getByRole("button", { name: "Deploy" }).click();

  await expect(page).toHaveURL(/\/definitions$/);
  const { base, xml } = engine.deployed[0];
  expect(base).toBe("d1");
  expect(xml).toContain('<pw:label action="Send" />');
  expect(xml).toContain("<pw:proxy />");
  expect(xml).toContain('<pw:participant name="team" group="Finance" />');
});

test("a people list takes a group's members and is deployed", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/new");
  await ready(page);

  await enter(page, "Name", "Purchase");
  await page.getByRole("button", { name: "Add participant" }).click();
  await enter(page, "Name of participant 1", "party");
  await page.getByLabel("Kind of participant 1").selectOption("people");
  await selectGroup(page, "Members of participant 1", "Finance");
  await page.getByRole("button", { name: "Remove Jane (jane)" }).click();
  await page.getByLabel("Who may start it").selectOption("party");

  await step(page, "first_step").click();
  await page
    .getByLabel("Who does it")
    .selectOption({ label: "Participant party" });
  await page.getByRole("button", { name: "Deploy" }).click();

  await expect(page).toHaveURL(/\/definitions$/);
  const { xml } = engine.deployed[0];
  expect(xml).toContain('<pw:member person="ben" />');
  expect(xml).not.toContain("jane");
  expect(xml).toMatch(/<pw:participant name="party">/);
  expect(xml).toContain('<pw:startRule kind="people" ref="party" />');
});

test("a person in two groups is listed once, under the first group", async ({
  page,
}) => {
  await stubEngine(page);
  await page.goto("/definitions/new");
  await ready(page);
  await page.getByRole("button", { name: "Add participant" }).click();
  await page.getByLabel("Kind of participant 1").selectOption("people");
  await page
    .getByRole("combobox", { name: "Members of participant 1", exact: true })
    .click();
  const headers = page.locator("ul.options li.group-header");
  await expect(headers).toHaveCount(1);
  await expect(headers).toContainText("Finance");
  await expect(page.getByRole("option", { name: "Jane (jane)" })).toHaveCount(
    1,
  );
});

test("a reloaded file resets the kind of a blank row", async ({ page }) => {
  await stubEngine(page, ["Designers"], BLANK_ROW_XML);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await page.getByLabel("Kind of participant 1").selectOption("people");
  await expect(
    page.getByRole("combobox", {
      name: "Members of participant 1",
      exact: true,
    }),
  ).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await page.locator('input[type="file"]').setInputFiles({
    name: "other.bpmn",
    mimeType: "application/xml",
    buffer: Buffer.from(BLANK_ROW_XML.replace('name="Draft"', 'name="Other"')),
  });
  await expect(page.getByLabel("Kind of participant 1")).toHaveValue("choice");
  await expect(
    page.getByLabel("Person or group of participant 1", { exact: true }),
  ).toBeVisible();
});

test("a people list opens and is deployed with its members intact", async ({
  page,
}) => {
  const engine = await stubEngine(page, ["Designers"], PEOPLE_XML);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await expect(page.getByLabel("Kind of participant 1")).toHaveValue("people");
  await expect(
    page.getByRole("button", { name: "Remove Jane (jane)" }),
  ).toBeVisible();
  await step(page, "write").click();
  await enter(page, "Button text", "Send");
  await page.getByRole("button", { name: "Deploy" }).click();

  await expect(page).toHaveURL(/\/definitions$/);
  const { xml } = engine.deployed[0];
  expect(xml).toContain('<pw:member person="jane" />');
  expect(xml).toContain(
    '<pw:member person="ben" provider="oidc:https://example.org" />',
  );
  expect(xml).toContain('<pw:startRule kind="people" ref="party" />');
});

test("renaming a participant renames every reference to it", async ({
  page,
}) => {
  const engine = await stubEngine(page, ["Designers"], REFERENCES_XML);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await enter(page, "Name of participant 1", "crew");
  await page.getByRole("button", { name: "Deploy" }).click();

  await expect(page).toHaveURL(/\/definitions$/);
  const { xml } = engine.deployed[0];
  for (const part of [
    '<pw:participant name="crew" group="Finance" />',
    '<pw:startRule kind="group" ref="crew" />',
    '<pw:actor source="participant" ref="crew" />',
    '<pw:deliverable recipient="crew" />',
    '"x-pw-people": "crew"',
  ])
    expect(xml).toContain(part);
  expect(xml).not.toContain("team");
});

test("one undo restores a renamed participant and its references", async ({
  page,
}) => {
  const engine = await stubEngine(page, ["Designers"], REFERENCES_XML);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await enter(page, "Name of participant 1", "crew");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(
    page.getByLabel("Name of participant 1", { exact: true }),
  ).toHaveValue("team");
  await page.getByRole("button", { name: "Deploy" }).click();

  await expect(page).toHaveURL(/\/definitions$/);
  const { xml } = engine.deployed[0];
  expect(xml).toContain('<pw:participant name="team" group="Finance" />');
  expect(xml).toContain('<pw:startRule kind="group" ref="team" />');
  expect(xml).toContain('<pw:actor source="participant" ref="team" />');
  expect(xml).not.toContain("crew");
});

test("a participant cannot take the name of another, and nothing changes", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/new");
  await ready(page);
  await enter(page, "Name", "Purchase");
  await page.getByRole("button", { name: "Add participant" }).click();
  await enter(page, "Name of participant 1", "first");
  await page.getByRole("button", { name: "Add participant" }).click();
  await enter(page, "Name of participant 2", "second");
  await enter(page, "Name of participant 2", "first");

  const name = page.getByLabel("Name of participant 2", { exact: true });
  await expect(name).toHaveAccessibleDescription(
    "Another participant already has this name.",
  );
  await expect(
    page.getByRole("alert").filter({
      hasText: "Another participant already has this name.",
    }),
  ).toBeVisible();
  await enter(page, "Process time zone", "Europe/Berlin");
  await page.getByRole("button", { name: "Deploy" }).click();

  await expect(page).toHaveURL(/\/definitions$/);
  const { xml } = engine.deployed[0];
  expect(xml).toContain('<pw:participant name="first" />');
  expect(xml).toContain('<pw:participant name="second" />');
});

test("a participant cannot lose its name, and nothing changes", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await enter(page, "Name of participant 1", "");

  const name = page.getByLabel("Name of participant 1", { exact: true });
  await expect(name).toHaveAccessibleDescription(
    "Enter a name for this participant.",
  );
  await expect(
    page.getByRole("alert").filter({
      hasText: "Enter a name for this participant.",
    }),
  ).toBeVisible();
  await enter(page, "Process time zone", "Europe/Berlin");
  await page.getByRole("button", { name: "Deploy" }).click();

  await expect(page).toHaveURL(/\/definitions$/);
  const { xml } = engine.deployed[0];
  expect(xml).toContain('<pw:participant name="team" group="Finance" />');
  expect(xml).toContain('<pw:startRule kind="group" ref="team" />');
  expect(xml).toContain('<pw:actor source="participant" ref="team" />');
});

test("only elements that the engine accepts are offered", async ({ page }) => {
  await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  const actions = (selector: string) =>
    page
      .locator(`${selector} .entry[data-action*="."]`)
      .evaluateAll((all) => all.map((e) => e.getAttribute("data-action")));
  expect((await actions(".djs-palette")).sort()).toEqual([
    "create.end-event",
    "create.exclusive-gateway",
    "create.parallel-gateway",
    "create.start-event",
    "create.user-task",
  ]);
  await step(page, "write").click();
  expect((await actions(".djs-context-pad")).sort()).toEqual([
    "append.end-event",
    "append.exclusive-gateway",
    "append.parallel-gateway",
    "append.user-task",
  ]);
});

test("a refused step is explained, marked and shown", async ({ page }) => {
  const engine = await stubEngine(page);
  engine.refusal = { status: 422, problem: "actor_count", element_id: "write" };
  await page.goto("/definitions/d1/edit");
  await expect(page.getByText("Choose who does this step.")).toBeVisible({
    timeout: 20_000,
  });
  await expect(step(page, "write")).toHaveClass(/faulty/);
  await page.getByRole("button", { name: "Show where" }).click();
  await expect(page.getByLabel("Who does it")).toBeVisible();

  engine.refusal = null;
  await enter(page, "Button text", "Send");
  await ready(page);
  await expect(step(page, "write")).not.toHaveClass(/faulty/);
});

test("a fault of the process leads to its settings and marks no step", async ({
  page,
}) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  engine.refusal = {
    status: 422,
    problem: "invalid_time_zone",
    element_id: "draft",
  };
  await step(page, "write").click();
  await page.getByLabel("Due date", { exact: true }).selectOption("after");
  await expect(page.getByText("Set a valid time zone")).toBeVisible();
  await expect(page.locator(".faulty")).toHaveCount(0);
  await page.getByRole("button", { name: "Show where" }).click();
  await expect(page.getByLabel("Process time zone")).toBeVisible();
});

test("an outdated edit is refused and the work is kept", async ({ page }) => {
  const engine = await stubEngine(page);
  await page.goto("/definitions/d1/edit");
  await ready(page);
  await step(page, "write").click();
  await enter(page, "Button text", "Send");
  engine.refusal = { status: 409, problem: "base_superseded" };
  await page.getByRole("button", { name: "Deploy" }).click();
  await expect(
    page.getByText("Someone deployed a newer version."),
  ).toBeVisible();

  let question = "";
  page.once("dialog", (dialog) => {
    question = dialog.message();
    return dialog.dismiss();
  });
  await page.getByRole("link", { name: "Werkbank" }).click();
  await expect.poll(() => question).toBe("Leave and lose your changes?");
  await expect(page.getByLabel("Button text")).toHaveValue("Send");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download" }).click();
  const file = await (await download).path();
  expect(readFileSync(file, "utf8")).toContain('action="Send"');
});

test("other people cannot open the editor", async ({ page }) => {
  await stubEngine(page, ["Finance"]);
  await page.goto("/definitions/new");
  await expect(
    page.getByText("Designers and administrators only."),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Processes" })).toHaveCount(0);
});

test("live: the engine accepts what the modeler writes", async ({ page }) => {
  test.skip(
    !PASSWORD_FILE,
    "set PROZESSWERK_DEV_PASSWORD_FILE to run the live spec",
  );
  await ignoreStoredLanguage(page);
  await page.goto("/login");
  await page.getByLabel("Username", { exact: true }).fill("jane");
  await page
    .getByLabel("Password", { exact: true })
    .fill(readFileSync(PASSWORD_FILE ?? "", "utf8").trim());
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: "Processes" }).click();
  await page.getByRole("link", { name: "Edit Team sign-off" }).click();
  await ready(page);

  await enter(page, "Process time zone", "Europe/Berlin");
  await step(page, "finalise").click();
  const due = page.getByLabel("Due date", { exact: true });
  for (const kind of ["after", "at"]) {
    await due.selectOption(kind);
    // The old answer stays until the next check, so wait for this check to end.
    await expect(page.getByText("Checking")).toBeVisible();
    await ready(page);
  }
  await due.selectOption("");
  // What the editor draws for a vote that can be blocked is complete.
  await page.getByLabel("When it is finished").selectOption("Quorum:all");
  await page.getByLabel("People may block this step").check();
  await expect(page.getByText("Checking")).toBeVisible();
  await ready(page);
  await page.getByRole("button", { name: "Undo" }).click();
  await page.locator('[data-action="append.end-event"]').click();
  await expect(
    page.getByText("A step can have only one connection in and one out."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await ready(page);
});
