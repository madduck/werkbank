import { expect, test, type Page, type Route } from "@playwright/test";

// The admin users page, with the engine stubbed. One local account and one provider account
// let the spec check that only local names turn into a rename control.
const ADMIN = {
  id: "a1",
  display_name: "Admin",
  email: null,
  groups: ["Administrators"],
  is_admin: true,
};
const USERS = {
  items: [
    {
      id: "u1",
      display_name: "Ada",
      is_active: true,
      groups: [],
      local_login: true,
    },
    {
      id: "u2",
      display_name: "Provider Pat",
      is_active: true,
      groups: [],
      local_login: false,
    },
  ],
  next_cursor: null,
};

/** Answers the engine calls the page makes, and records display-name saves. */
async function stubEngine(page: Page): Promise<{ saves: unknown[] }> {
  const saves: unknown[] = [];
  await page.route("**/api/v1/**", async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    const method = route.request().method();
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    if (pathname === "/api/v1/auth/me") return json(ADMIN);
    if (pathname === "/api/v1/users" && method === "GET") return json(USERS);
    if (pathname === "/api/v1/groups")
      return json({ items: [], next_cursor: null });
    if (pathname === "/api/v1/users/u1/display-name" && method === "POST") {
      saves.push(route.request().postDataJSON());
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({
      status: 404,
      contentType: "application/problem+json",
      body: '{"type":"about:blank"}',
    });
  });
  return { saves };
}

async function openRename(page: Page) {
  await page.goto("/admin/users");
  await page.getByRole("button", { name: "Ada", exact: true }).click();
  await expect(page.getByLabel("Display name of Ada")).toBeFocused();
}

test("clicking a local name opens the field, and only local names are buttons", async ({
  page,
}) => {
  await stubEngine(page);
  await page.goto("/admin/users");
  await expect(
    page.getByRole("button", { name: "Ada", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Provider Pat", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText("Provider Pat", { exact: true })).toBeVisible();
});

test("Escape closes the field while it has focus", async ({ page }) => {
  await stubEngine(page);
  await openRename(page);
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Display name of Ada")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cancel" })).toHaveCount(0);
  await expect(page.getByText("Enter saves. Escape cancels.")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Ada", exact: true }),
  ).toBeVisible();
});

test("Escape closes the field after focus has left it", async ({ page }) => {
  await stubEngine(page);
  await openRename(page);
  await page.getByRole("heading", { name: "Users", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Display name of Ada")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cancel" })).toHaveCount(0);
});

test("Escape closes the field from the Cancel button", async ({ page }) => {
  await stubEngine(page);
  await openRename(page);
  await page.getByRole("button", { name: "Cancel" }).focus();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Display name of Ada")).toHaveCount(0);
});

test("Enter saves the new name and closes the field", async ({ page }) => {
  const { saves } = await stubEngine(page);
  await openRename(page);
  await page.getByLabel("Display name of Ada").fill("Ada Lovelace");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Display name of Ada")).toHaveCount(0);
  expect(saves).toEqual([{ display_name: "Ada Lovelace" }]);
});
