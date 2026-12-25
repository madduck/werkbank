import { expect, test, type Page } from "@playwright/test";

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
    if (path === "/runs/r1")
      return route.fulfill({
        json: {
          id: "r1",
          definition_id: "d1",
          starter_id: "u1",
          name: null,
          status: "running",
          head_seq: 3,
          started_at: "2026-12-01T09:00:00Z",
          completed_at: null,
          active_steps: [],
        },
      });
    if (path === "/runs/r1/tasks")
      return route.fulfill({
        json: {
          items: [
            {
              id: "t1",
              run_id: "r1",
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
              candidates: {},
              actor: { id: "user-1", display_name: "Person 1" },
            },
          ],
          next_cursor: null,
        },
      });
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
  await expect(page.getByText("Process 2")).toBeVisible();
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

test("a step that asks for people cannot be recorded here, and says so", async ({
  page,
}) => {
  await stub(page);
  await page.goto("/admin/runs/r1");
  await page.getByRole("button", { name: "Record as Person 1" }).click();
  await expect(page.getByText(/asks for people/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Record for Person 1" }),
  ).toBeDisabled();
});
