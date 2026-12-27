import { expect, test, type Page } from "./stubbed";

// Blocking a step, and what others read about it. The live spec covers the engine's side.
const person = (name: string) => ({ id: `id-${name}`, display_name: name });
const TASK = {
  id: "t1",
  run_id: "r1",
  activation_id: "a1",
  step_id: "review",
  step_name: "Review",
  action_label: "Approve",
  done_label: "Approved",
  status: "waiting",
  deadline_at: null,
  head_seq: 7,
  form: {
    type: "object",
    required: ["note"],
    properties: { note: { type: "string", maxLength: 100, title: "Note" } },
  },
  inputs: [],
  returned: null,
  previous: null,
  unapproved: null as object | null,
  can_block: true,
  can_abstain: true,
  candidates: {},
};

async function open(page: Page, task: typeof TASK, status = 200) {
  const sent: unknown[] = [];
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/v1", "");
    if (path === "/tasks/t1") return route.fulfill({ json: task });
    if (path === "/tasks/t1/submissions") {
      sent.push(request.postDataJSON());
      return route.fulfill({
        status,
        json:
          status === 200
            ? {}
            : { type: "https://prozesswerk.example/problems/stale_revision" },
      });
    }
    return route.fulfill({ status: 404, json: { type: "about:blank" } });
  });
  await page.goto("/tasks/t1");
  return sent;
}

test("a block asks for a reason and sends nothing from the form", async ({
  page,
}) => {
  const sent = await open(page, TASK);
  await page.getByLabel("Note").fill("Half an answer");
  await page.getByRole("button", { name: "Block…" }).click();
  const dialog = page.getByRole("dialog", { name: "Block Review?" });
  const confirm = dialog.getByRole("button", { name: "Block" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/^Reason/).fill("No total");
  await confirm.click();
  await expect(page.getByText("Blocked", { exact: true })).toBeVisible();
  expect(sent).toEqual([
    { head_seq: 7, choice: "veto", reason: "No total", data: {} },
  ]);
});

test("a refused block keeps the form and says why", async ({ page }) => {
  await open(page, TASK, 409);
  await page.getByLabel("Note").fill("My words");
  await page.getByRole("button", { name: "Block…" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Reason/).fill("No total");
  await dialog.getByRole("button", { name: "Block" }).click();
  await expect(page.getByText(/moved on while you worked/)).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel("Note")).toHaveValue("My words");
});

test("an abstention needs no reason", async ({ page }) => {
  const sent = await open(page, TASK);
  await page.getByRole("button", { name: "Abstain…" }).click();
  const dialog = page.getByRole("dialog", { name: "Abstain from Review?" });
  await dialog.getByRole("button", { name: "Abstain" }).click();
  await expect(page.getByText("Abstained", { exact: true })).toBeVisible();
  expect(sent).toEqual([{ head_seq: 7, choice: "note", data: {} }]);
});

for (const [outcome, title] of [
  ["veto", "Review was blocked"],
  ["expired", "Review got too few approvals"],
] as const)
  test(`whoever continues reads who did not approve (${outcome})`, async ({
    page,
  }) => {
    await open(page, {
      ...TASK,
      step_name: "Draft",
      can_block: false,
      can_abstain: false,
      unapproved: {
        step_id: "review",
        step_name: "Review",
        outcome,
        answers: [
          { by: person("Joe"), choice: "veto", reason: "No total" },
          { by: person("Mary"), choice: "note", reason: null },
        ],
      },
    });
    const note = page.getByRole("region", { name: title });
    await expect(note.getByRole("term")).toHaveText([
      "Joe (blocked)",
      "Mary (abstained)",
    ]);
    await expect(note.getByRole("definition")).toHaveText([
      "No total",
      "No reason given",
    ]);
    await expect(
      page.getByRole("button", { name: /^(Block|Abstain)/ }),
    ).toHaveCount(0);
  });
