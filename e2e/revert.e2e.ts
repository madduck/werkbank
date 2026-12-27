import { expect, test, type Page } from "./stubbed";

// What the engine refuses, and what the page sends. The live spec covers the normal way.
const person = (name: string) => ({ id: `id-${name}`, display_name: name });
const step = (id: string, name: string, undoes: string[] | null) => ({
  id: `a-${id}`,
  step_id: id,
  step_name: name,
  status: "done",
  activated_at: "2026-12-01T09:00:00Z",
  closed_at: "2026-12-01T10:00:00Z",
  deadline_at: null,
  waiting_on: [],
  done_by: [],
  tally: null,
  can_close: false,
  undoes,
});

async function open(page: Page, problem: string | null) {
  const sent: unknown[] = [];
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/v1", "");
    const run = {
      id: "r1",
      definition_id: "d1",
      starter_id: "id-Jane",
      name: "Q1 budget",
      status: "completed",
      head_seq: 9,
      started_at: "2026-12-01T09:00:00Z",
      completed_at: "2026-12-01T10:00:00Z",
      active_steps: [],
      results: [],
    };
    if (path === "/auth/me")
      return route.fulfill({
        json: {
          ...person("Jane"),
          email: null,
          groups: [],
          is_admin: false,
          has_local_password: false,
          locale: null,
        },
      });
    if (path.startsWith("/runs/r1/revert")) {
      sent.push([path, request.postDataJSON()]);
      return problem
        ? route.fulfill({
            status: 409,
            json: { type: `https://prozesswerk.example/problems/${problem}` },
          })
        : route.fulfill({ json: run });
    }
    if (path === "/runs/r1") return route.fulfill({ json: run });
    if (path === "/runs/r1/activations")
      return route.fulfill({
        json: {
          items: [
            step("draft", "Draft", ["legal", "sign"]),
            step("legal", "Legal", null),
            step("sign", "Sign-off", []),
          ],
          upcoming: [],
          reverts: [
            {
              by: person("Joe"),
              at: "2026-12-01T09:30:00Z",
              reason: null,
              step_id: "legal",
              step_name: "Legal",
              blocked_step_id: null,
              blocked_step_name: null,
              blocked_outcome: null,
              undone_by: null,
              can_undo: true,
              discards: [],
            },
          ],
          head_seq: 9,
        },
      });
    if (path === "/tasks")
      return route.fulfill({ json: { items: [], next_cursor: null } });
    if (path === "/runs/r1/deliverables")
      return route.fulfill({
        json: { steps: {}, names: {}, labels: {}, links: {}, head_seq: 9 },
      });
    return route.fulfill({ status: 404, json: { type: "about:blank" } });
  });
  await page.goto("/runs/r1");
  await expect(page.getByText("Joe sent the run back to Legal.")).toBeVisible();
  return sent;
}

test("only allowed steps can be chosen, and the page says what is undone", async ({
  page,
}) => {
  const sent = await open(page, null);
  await expect(page.getByRole("button", { name: /^Send back to/ })).toHaveCount(
    2,
  );
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Send back to Sign-off…" }).click();
  await expect(dialog).toContainText("No other step is undone.");
  await dialog.getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("button", { name: "Send back to Draft…" }).click();
  await expect(dialog).toContainText("undone too: Legal, Sign-off.");
  await dialog.getByLabel(/^Reason/).fill("New figures");
  await dialog.getByRole("button", { name: "Send back" }).click();
  await expect(page.getByText("The run was sent back.")).toBeVisible();
  // Nothing newer would be lost, so undoing asks for no reason.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("back to where it was")).toBeVisible();
  expect(sent).toEqual([
    [
      "/runs/r1/revert",
      { target_step: "draft", reason: "New figures", head_seq: 9 },
    ],
    ["/runs/r1/revert/undo", { head_seq: 9, reason: null }],
  ]);
});

for (const [problem, message] of [
  ["stale_revision", /has changed in the meantime/],
  ["step_has_no_actor", /Nobody with an active account/],
  ["something_new", /did not work/],
] as const)
  test(`a refusal as ${problem} is explained`, async ({ page }) => {
    await open(page, problem);
    await page.getByRole("button", { name: "Send back to Draft…" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/^Reason/).fill("New figures");
    await dialog.getByRole("button", { name: "Send back" }).click();
    await expect(page.getByText(message)).toBeVisible();
    await expect(dialog).toBeHidden();
  });
