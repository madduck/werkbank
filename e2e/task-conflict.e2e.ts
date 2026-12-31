import { aroundTask, expect, test, type Page } from "./stubbed";

/** A task whose first submission is refused with `problem`. Afterwards, the task has `status`. */
async function refuse(page: Page, problem: string, status: string) {
  const sent: { head_seq: number; data: unknown; key: string }[] = [];
  const task = () => ({
    id: "t1",
    run_id: "r1",
    activation_id: "a1",
    step_id: "draft",
    step_name: "Draft",
    action_label: "Send",
    done_label: "Drafted",
    status: sent.length ? status : "waiting",
    deadline_at: null,
    unapproved: null,
    can_block: false,
    can_abstain: false,
    head_seq: sent.length ? 5 : 3,
    form: {
      type: "object",
      properties: { note: { type: "string", maxLength: 100, title: "Note" } },
    },
    inputs: [],
    candidates: {},
  });
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/v1", "");
    if (path === "/tasks/t1") return route.fulfill({ json: task() });
    if (path === "/tasks/t1/submissions") {
      sent.push({
        ...request.postDataJSON(),
        key: request.headers()["idempotency-key"],
      });
      return sent.length === 1
        ? route.fulfill({
            status: 409,
            json: {
              type: `https://prozesswerk.example/problems/${problem}`,
              title: "Conflict",
            },
          })
        : route.fulfill({ json: {} });
    }
    const around = aroundTask(path, task());
    if (around) return route.fulfill({ json: around });
    return route.fulfill({ status: 404, json: { type: "about:blank" } });
  });
  await page.goto("/tasks/t1");
  await page.getByLabel("Note").fill("My words");
  await page.getByRole("button", { name: "Send" }).click();
  return sent;
}

test("an outdated submission reloads the task, keeps the values and waits for the person", async ({
  page,
}) => {
  const sent = await refuse(page, "stale_revision", "waiting");
  await expect(page.getByText(/moved on while you worked/)).toBeVisible();
  await expect(page.getByLabel("Note")).toHaveValue("My words");
  expect(sent).toHaveLength(1);

  await page.getByRole("button", { name: "Send" }).click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toMatchObject({ head_seq: 5, data: { note: "My words" } });
  expect(sent[1].key).not.toBe(sent[0].key);
});

for (const [problem, status, message] of [
  ["already_submitted", "submitted", /already submitted this task/],
  ["activation_closed", "cancelled", /step closed before/],
  ["run_not_running", "cancelled", /run has ended/],
  ["idempotency_conflict", "waiting", /conflicts with an earlier one/],
] as const) {
  test(`a refusal as ${problem} says why`, async ({ page }) => {
    await refuse(page, problem, status);
    await expect(page.getByText(message)).toBeVisible();
    await expect(page.getByRole("button", { name: "Send" })).toHaveCount(
      status === "waiting" ? 1 : 0,
    );
  });
}
