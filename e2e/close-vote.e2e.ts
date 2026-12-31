import { expect, test, type Page } from "./stubbed";

// Closing a vote by hand. The live spec covers the engine's side.
const person = (name: string) => ({ id: `id-${name}`, display_name: name });
const TALLY = {
  needed: 2,
  approvals: 1,
  blocks: 0,
  abstentions: 1,
  waiting: 1,
};

async function open(page: Page, tally = TALLY, problem?: string) {
  const sent: unknown[] = [];
  const run = {
    id: "r1",
    definition_id: "d1",
    starter_id: "id-Jane",
    name: "Q1 budget",
    status: "running",
    head_seq: 9,
    started_at: "2026-12-01T09:00:00Z",
    completed_at: null,
    active_steps: [],
    results: [],
  };
  const vote = {
    id: "a1",
    step_id: "decide",
    step_name: "Decide",
    status: "open",
    activated_at: "2026-12-01T09:00:00Z",
    closed_at: null,
    deadline_at: null,
    waiting_on: [person("Mary")],
    done_by: [
      { ...person("Ben"), proxy: false, choice: "count", reason: null },
      { ...person("Joe"), proxy: false, choice: "note", reason: "Not there" },
    ],
    tally,
    can_close: true,
    undoes: null,
  };
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/v1", "");
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/auth/me")
      return json({
        ...person("Alice"),
        email: null,
        groups: [],
        is_admin: false,
        has_local_password: false,
        locale: null,
      });
    if (path === "/activations")
      return json({
        items: [
          {
            activation_id: "a1",
            run_id: "r1",
            head_seq: 9,
            step_id: "decide",
            step_name: "Decide",
            activated_at: "2026-12-01T09:00:00Z",
            deadline_at: "2026-12-05T09:00:00Z",
            next_escalation: "end",
            tally,
          },
        ],
        next_cursor: null,
      });
    if (path === "/activations/a1/close") {
      sent.push(request.postDataJSON());
      return problem
        ? route.fulfill({
            status: 409,
            json: { type: `https://prozesswerk.example/problems/${problem}` },
          })
        : json(run);
    }
    if (path === "/runs/r1") return json(run);
    if (path === "/runs/r1/activations")
      return json({ items: [vote], upcoming: [], reverts: [], head_seq: 9 });
    if (path === "/runs/r1/deliverables")
      return json({ steps: {}, names: {}, labels: {}, links: {}, head_seq: 9 });
    if (path === "/definitions/d1") return json({ id: "d1", name: "Budget" });
    return json({ items: [], next_cursor: null });
  });
  return sent;
}

test("the dashboard leads to a vote, which is closed with a warning", async ({
  page,
}) => {
  const sent = await open(page);
  await page.goto("/");
  const votes = page.getByRole("region", { name: "Votes for you to close" });
  await expect(votes.getByRole("listitem")).toContainText(
    "1 of 2 needed approvals · 1 abstained · 1 not answered yet",
  );
  await votes.getByRole("link", { name: "Decide" }).click();

  const step = page
    .getByRole("region", { name: "Steps" })
    .getByRole("listitem")
    .filter({ hasText: "Decide" });
  await expect(step).toContainText("Joe (abstained)");
  await expect(step).toContainText("Joe: Not there");
  await page.getByRole("button", { name: "Close vote…" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Close the vote on Decide?",
  });
  await expect(dialog).toContainText("only 1 of 2 needed approvals");
  await expect(dialog).toContainText("People who have not answered: 1.");
  await dialog.getByRole("button", { name: "Close vote" }).click();
  await expect(page.getByText("The vote is closed.")).toBeVisible();
  expect(sent).toEqual([{ head_seq: 9 }]);
});

test("a vote that changed meanwhile is not closed", async ({ page }) => {
  await open(
    page,
    { ...TALLY, approvals: 2, abstentions: 0, waiting: 0 },
    "stale_revision",
  );
  await page.goto("/runs/r1");
  await page.getByRole("button", { name: "Close vote…" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("ends as approved");
  await dialog.getByRole("button", { name: "Close vote" }).click();
  await expect(page.getByText(/has changed in the meantime/)).toBeVisible();
});

test("a vote whose due date has passed closes without the reader", async ({
  page,
}) => {
  await open(page, TALLY, "deadline_passed");
  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Votes for you to close" }),
  ).toContainText("closes by itself");
  await page.goto("/runs/r1");
  await page.getByRole("button", { name: "Close vote…" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close vote" })
    .click();
  await expect(
    page.getByText("The due date has passed. The vote is closing by itself."),
  ).toBeVisible();
});
