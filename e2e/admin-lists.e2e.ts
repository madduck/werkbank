import { aroundTask, expect, test, type Page } from "./stubbed";

// Long lists and refusals on the administration pages. The engine is stubbed.
const user = (n: number) => ({
  id: `user-${n}`,
  display_name: `Person ${n}`,
  is_active: true,
  groups: [],
  local_login: true,
});
const group = (n: number) => ({
  id: `group-${n}`,
  name: `Group ${n}`,
  members: [],
});
const definition = (n: number) => ({
  id: `d${n}`,
  name: `Process ${n}`,
  version: 1,
});

/** Serves each list in two pages of one row, whatever `limit` asks for. */
async function stub(page: Page) {
  const lists: Record<string, (n: number) => unknown> = {
    "/users": user,
    "/groups": group,
    "/definitions": definition,
  };
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace("/api/v1", "");
    if (path === "/auth/me")
      return route.fulfill({
        json: {
          id: "u1",
          display_name: "Ops",
          email: null,
          groups: ["Administrators"],
          is_admin: true,
          has_local_password: false,
          locale: null,
        },
      });
    if (path === "/auth/methods")
      return route.fulfill({
        json: { oidc: false, local: true, password_min_length: 12 },
      });
    if (request.method() === "POST")
      return route.fulfill({
        status: 409,
        json: {
          type: `https://prozesswerk.example/problems/${path === "/users" ? "username_taken" : "group_taken"}`,
          title: "Conflict",
        },
      });
    if (lists[path]) {
      const second = url.searchParams.get("cursor") === "p/2=";
      return route.fulfill({
        json: {
          items: [lists[path](second ? 2 : 1)],
          next_cursor: second ? null : "p/2=",
        },
      });
    }
    if (path === "/runs/r1/tasks")
      return route.fulfill({
        json: {
          items: [
            {
              id: "t1",
              run_id: "r1",
              activation_id: "a1",
              step_id: "pick",
              step_name: "Pick",
              deadline_at: null,
              head_seq: 3,
              form: {
                type: "object",
                properties: {
                  people: {
                    type: "array",
                    maxItems: 3,
                    items: { type: "string", maxLength: 36 },
                    "x-pw-people": "team",
                  },
                },
              },
              candidates: {
                people: [
                  { id: "user-1", display_name: "Person 1" },
                  { id: "user-2", display_name: "Person 2" },
                ],
              },
              actor: { id: "user-1", display_name: "Person 1" },
            },
          ],
          next_cursor: null,
        },
      });
    const around = aroundTask(path, {
      id: "t1",
      activation_id: "a1",
      step_id: "pick",
      step_name: "Pick",
      status: "waiting",
    });
    // The task is not the administrator's own.
    if (path === "/tasks")
      return route.fulfill({ json: { items: [], next_cursor: null } });
    if (around) return route.fulfill({ json: around });
    return route.fulfill({ status: 404, json: { type: "about:blank" } });
  });
}

test("everyone and every group is listed and can be picked", async ({
  page,
}) => {
  await stub(page);
  await page.goto("/admin/users");
  await expect(
    page.getByRole("combobox", { name: "Groups of Person 2" }),
  ).toBeVisible();
  await page.getByRole("combobox", { name: "Members of Group 2" }).click();
  await expect(
    page.getByRole("option", { name: "Person 2", exact: true }),
  ).toBeVisible();
});

test("every definition is listed", async ({ page }) => {
  await stub(page);
  await page.goto("/admin/definitions");
  await expect(page.getByRole("main").getByText("Process 2")).toBeVisible();
});

test("a name that is taken is refused with a reason", async ({ page }) => {
  await stub(page);
  await page.goto("/admin/users");
  await page.getByLabel("Username", { exact: true }).fill("jane");
  await page.getByLabel("Password", { exact: true }).fill("a long password");
  await page.getByRole("button", { name: "Add user" }).click();
  await expect(
    page.getByText("An account with this username exists."),
  ).toBeVisible();
  await page.getByLabel("Group name").fill("Finance");
  await page.getByRole("button", { name: "Add group" }).click();
  await expect(page.getByText("A group with this name exists.")).toBeVisible();
});

test("an administrator picks people when recording a step for someone else", async ({
  page,
}) => {
  await stub(page);
  const sent: unknown[] = [];
  await page.route("**/api/v1/tasks/t1/submissions", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: {} });
  });
  await page.goto("/admin/runs/r1");
  await expect(page).toHaveURL(/\/runs\/r1$/);
  // Nobody may take the step of someone else for their own, so its form is closed at first.
  const record = page.getByRole("button", { name: "Record as Person 1" });
  await expect(record).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Person 2" })).toHaveCount(0);
  await record.click();
  await page.getByRole("checkbox", { name: "Person 2" }).check();
  await page.getByLabel("Reason (required)").fill("Away this week");
  await page.getByRole("button", { name: "Record for Person 1" }).click();
  await expect
    .poll(() => sent)
    .toEqual([
      {
        head_seq: 3,
        data: { people: ["user-2"] },
        reason: "Away this week",
      },
    ]);
});

test("an administrator cancels a run on its page", async ({ page }) => {
  await stub(page);
  const sent: unknown[] = [];
  await page.route("**/api/v1/runs/r1/cancel", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: {} });
  });
  await page.goto("/runs/r1");
  await page.getByRole("button", { name: "Cancel run" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Reason/).fill("Started twice");
  await dialog.getByRole("button", { name: "Cancel run" }).click();
  await expect(page.getByText("Run cancelled.")).toBeVisible();
  expect(sent).toEqual([{ reason: "Started twice" }]);
});
