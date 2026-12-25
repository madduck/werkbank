import { expect, test, type Page, type Route } from "@playwright/test";

// The side panel and the preferences menu, with the engine stubbed. The test sets the user's
// groups and admin flag.
async function stubEngine(
  page: Page,
  user: { groups: string[]; is_admin: boolean },
) {
  await page.route("**/api/v1/**", async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    if (pathname === "/api/v1/auth/me")
      return json({ id: "u1", display_name: "Dee", email: null, ...user });
    if (
      ["/api/v1/tasks", "/api/v1/runs", "/api/v1/definitions"].includes(
        pathname,
      )
    )
      return json({ items: [], next_cursor: null });
    return route.fulfill({
      status: 404,
      contentType: "application/problem+json",
      body: '{"type":"about:blank"}',
    });
  });
}

test.use({ locale: "en-US" });

const menu = (page: Page) =>
  page.getByRole("button", { name: "Menu", exact: true });
const link = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true });

test("ordinary users see only the dashboard and runs", async ({ page }) => {
  await stubEngine(page, { groups: ["Finance"], is_admin: false });
  await page.goto("/");
  await menu(page).hover();
  await expect(link(page, "Runs")).toBeVisible();
  await expect(link(page, "Processes")).toHaveCount(0);
  await expect(link(page, "Admin")).toHaveCount(0);
});

test("in hover mode the panel opens on hover and leads to the runs", async ({
  page,
}) => {
  await stubEngine(page, { groups: ["Designers"], is_admin: false });
  await page.goto("/");
  await expect(link(page, "Runs")).toBeHidden();
  await menu(page).hover();
  await expect(link(page, "Processes")).toBeVisible();
  await expect(link(page, "Webhooks")).toBeVisible();
  await expect(link(page, "Admin")).toHaveCount(0);
  await link(page, "Runs").click();
  await expect(page).toHaveURL(/\/runs$/);
  await expect(
    page.getByRole("heading", { name: "Runs", exact: true }),
  ).toBeVisible();
});

test("a pinned panel stays open on wide screens and opens from the menu on narrow ones", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("werkbank-side-panel", "pinned"),
  );
  await stubEngine(page, { groups: [], is_admin: true });
  await page.goto("/");
  await expect(link(page, "Admin")).toBeVisible();
  await expect(menu(page)).toBeHidden();
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(link(page, "Runs")).toBeHidden();
  await menu(page).click();
  await expect(link(page, "Runs")).toBeVisible();
});

test("the preferences menu switches the panel mode and keeps it", async ({
  page,
}) => {
  await stubEngine(page, { groups: [], is_admin: false });
  await page.goto("/");
  await expect(link(page, "Runs")).toBeHidden();
  await page.getByText("Dee", { exact: true }).click();
  await page
    .getByRole("combobox", { name: "Side panel" })
    .selectOption("pinned");
  await expect(link(page, "Runs")).toBeVisible();
  await page.reload();
  await expect(link(page, "Runs")).toBeVisible();
});
