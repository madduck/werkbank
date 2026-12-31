import { aroundTask, expect, test, type Page } from "./stubbed";

// The task page with every kind of field, used with the keyboard alone. The engine is stubbed.
const PEOPLE = [
  { id: "u-1", display_name: "Ada" },
  { id: "u-2", display_name: "Grace" },
];
const text = { type: "string", maxLength: 100 };
const TASK = {
  id: "t1",
  run_id: "r1",
  activation_id: "a1",
  step_id: "draft",
  step_name: "Draft",
  action_label: "Send",
  done_label: "Drafted",
  status: "waiting",
  deadline_at: null,
  unapproved: null,
  can_block: false,
  can_abstain: false,
  head_seq: 3,
  form: {
    type: "object",
    required: ["title", "people"],
    properties: {
      title: { ...text, title: "Title", description: "A few words" },
      long: { ...text, maxLength: 4000, title: "Details" },
      amount: { type: "integer", title: "Amount" },
      due: { ...text, format: "date", title: "Due" },
      doc: { ...text, format: "uri", title: "Document" },
      agreed: { type: "boolean", title: "Agreed" },
      kind: { ...text, enum: ["small", "large"], title: "Kind" },
      people: {
        type: "array",
        maxItems: 3,
        items: text,
        title: "Reviewers",
        "x-pw-people": "team",
      },
      lead: { ...text, title: "Lead", "x-pw-person": "people" },
      one: {
        type: "array",
        maxItems: 1,
        items: text,
        title: "Approver",
        "x-pw-people": "team",
      },
    },
  },
  inputs: [],
  candidates: { people: PEOPLE, one: PEOPLE },
};

interface Refusal {
  status: number;
  problem?: string;
  fields?: Record<string, string>;
}

/** Opens the task. Each submission gets the next refusal, and is accepted when none is left. */
async function open(page: Page, refusals: Refusal[] = [], after = "waiting") {
  const sent: { data: Record<string, unknown> }[] = [];
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/v1", "");
    if (path === "/tasks/t1")
      return route.fulfill({
        json: { ...TASK, status: sent.length ? after : "waiting" },
      });
    if (path === "/tasks/t1/submissions") {
      const refusal = refusals[sent.length];
      sent.push(request.postDataJSON());
      return refusal
        ? route.fulfill({
            status: refusal.status,
            json: {
              type: `https://prozesswerk.example/problems/${refusal.problem ?? "invalid_request"}`,
              fields: refusal.fields,
            },
          })
        : route.fulfill({ json: {} });
    }
    const around = aroundTask(path, {
      ...TASK,
      status: sent.length ? after : "waiting",
    });
    if (around) return route.fulfill({ json: around });
    return route.fulfill({ status: 404, json: { type: "about:blank" } });
  });
  await page.goto("/tasks/t1");
  await expect(page.getByLabel("Title")).toBeVisible();
  return sent;
}

test("every kind of field can be filled in and sent with the keyboard", async ({
  page,
}) => {
  const sent = await open(page, [], "submitted");
  const press = (key: string) => page.keyboard.press(key);
  /** Tabs on until the control has the focus, and checks that this shows. */
  async function reach(name: string, role: "textbox" | "checkbox" | "other") {
    const control =
      role === "other"
        ? page.getByLabel(name, { exact: true })
        : page.getByRole(role, { name, exact: role === "checkbox" });
    // A date input has a stop for each part of the date.
    for (let i = 0; i < 6; i++) {
      if (await control.evaluate((el) => el === document.activeElement)) break;
      await press("Tab");
    }
    await expect(control).toBeFocused();
    await expect(control).toHaveCSS("outline-style", "solid");
    const target = role === "checkbox" ? control.locator("..") : control;
    const { height } = (await target.boundingBox())!;
    expect(height, `height of ${name}`).toBeGreaterThanOrEqual(44);
  }

  await page.getByLabel("Title").focus();
  await reach("Title", "textbox");
  await page.keyboard.type("Report");
  await reach("Details", "textbox");
  await page.keyboard.type("Two lines");
  await reach("Amount", "other");
  await page.keyboard.type("12");
  await reach("Due", "other");
  await page.keyboard.type("02282027");
  await reach("Document", "textbox");
  await page.keyboard.type("https://example.org/doc");
  await reach("Agreed", "checkbox");
  await press("Space");
  await reach("Kind", "other");
  await page.keyboard.type("large");
  await reach("Ada", "checkbox");
  await press("Space");
  await reach("Grace", "checkbox");
  await press("Space");
  await reach("Lead", "other");
  await page.keyboard.type("Grace");
  await reach("Approver", "other");
  await page.keyboard.type("Ada");
  await press("Tab");
  const send = page.getByRole("button", { name: "Send" });
  await expect(send).toBeFocused();
  expect((await send.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await press("Enter");

  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].data).toEqual({
    title: "Report",
    long: "Two lines",
    amount: 12,
    due: "2027-02-28",
    doc: "https://example.org/doc",
    agreed: true,
    kind: "large",
    people: ["u-1", "u-2"],
    lead: "u-2",
    one: ["u-1"],
  });
  // The page of the run stays, and the focus goes to the step that is done now.
  await expect(page.getByText("Drafted", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Draft" })).toBeFocused();
});

test("a refused field takes the focus, and says that it is wrong and why", async ({
  page,
}) => {
  await open(page, [
    { status: 422, fields: { people: "required", amount: "minimum" } },
    { status: 422, fields: { people: "required" } },
  ]);
  await expect(page).toHaveTitle("Q1 budget · Werkbank");
  await page.getByLabel("Title").fill("Report");
  await page.getByLabel("Title").press("Enter");

  const amount = page.getByLabel("Amount");
  await expect(amount).toBeFocused();
  await expect(amount).toHaveAttribute("aria-invalid", "true");
  await expect(amount).toHaveAccessibleDescription("This value is too small.");
  await expect(page.getByLabel("Title")).not.toHaveAttribute("aria-invalid");

  // Checkboxes cannot be required one by one, so the name of the group says it.
  const group = page.getByRole("group", { name: "Reviewers (required)" });
  await expect(group).toHaveAccessibleDescription("This field is required.");
  await amount.press("Enter");
  await expect(group.getByRole("checkbox", { name: "Ada" })).toBeFocused();
});

test("a refusal without a field leaves the focus where the person can go on", async ({
  page,
}) => {
  await open(page, [{ status: 409, problem: "stale_revision" }]);
  await page.getByLabel("Title").fill("Report");
  await page.getByRole("button", { name: "Send" }).press("Enter");
  await expect(page.getByText(/moved on while you worked/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Send" })).toBeFocused();
});

test("when the task is closed to the person, the focus goes to its heading", async ({
  page,
}) => {
  await open(
    page,
    [{ status: 409, problem: "activation_closed" }],
    "cancelled",
  );
  await page.getByLabel("Title").fill("Report");
  await page.getByRole("button", { name: "Send" }).press("Enter");
  await expect(page.getByText(/step closed before/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Draft" })).toBeFocused();
});
