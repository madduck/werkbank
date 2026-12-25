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

const panel = (page: Page) => page.locator("#side-panel");
const link = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true });
const radio = (page: Page, name: string) =>
  page.getByRole("radio", { name, exact: true });
// The visible label, which is what a user clicks.
const modeLabel = (page: Page, name: string) =>
  page.locator("label").filter({ has: radio(page, name) });

// The panel is 3rem wide when collapsed and 14rem when expanded.
async function panelWidth(page: Page) {
  return (await panel(page).boundingBox())?.width ?? 0;
}

test("ordinary users see only runs", async ({ page }) => {
  await stubEngine(page, { groups: ["Finance"], is_admin: false });
  await page.goto("/");
  await expect(link(page, "Runs")).toBeVisible();
  await expect(link(page, "Processes")).toHaveCount(0);
  await expect(link(page, "Admin")).toHaveCount(0);
});

test("expand on hover overlays the page and pulls back in", async ({
  page,
}) => {
  await stubEngine(page, { groups: ["Designers"], is_admin: false });
  await page.goto("/");
  // The mode row is hidden at rest in this mode, so the role query includes hidden elements.
  await expect(
    page.getByRole("radio", {
      name: "Expand on hover",
      exact: true,
      includeHidden: true,
    }),
  ).toBeChecked();
  const pageLeft = await page.locator("main").boundingBox();
  expect(await panelWidth(page)).toBeLessThan(60);
  await panel(page).hover();
  await expect.poll(() => panelWidth(page)).toBeGreaterThan(200);
  // The page does not move when the panel opens.
  expect((await page.locator("main").boundingBox())?.x).toBe(pageLeft?.x);
  await link(page, "Processes").click();
  await expect(page).toHaveURL(/\/definitions$/);
  await page.mouse.move(600, 400);
  await expect.poll(() => panelWidth(page)).toBeLessThan(60);
});

test("collapsed shows one button that turns on expand on hover", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("werkbank-side-panel-mode", "collapsed"),
  );
  await stubEngine(page, { groups: [], is_admin: false });
  await page.goto("/");
  await expect(page.getByRole("radio")).toHaveCount(0);
  await page.getByRole("button", { name: "Expand on hover" }).click();
  await expect(radio(page, "Expand on hover")).toBeChecked();
  await page.mouse.move(600, 400);
  await expect.poll(() => panelWidth(page)).toBeLessThan(60);
});

test("collapsed keeps the rail narrow even on hover", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("werkbank-side-panel-mode", "collapsed"),
  );
  await stubEngine(page, { groups: [], is_admin: false });
  await page.goto("/");
  await panel(page).hover();
  await page.waitForTimeout(300);
  expect(await panelWidth(page)).toBeLessThan(60);
});

test("expanded takes its width from the page and keeps it", async ({
  page,
}) => {
  await stubEngine(page, { groups: [], is_admin: true });
  await page.goto("/");
  await panel(page).hover();
  await modeLabel(page, "Expanded").click();
  await expect.poll(() => panelWidth(page)).toBeGreaterThan(200);
  const main = await page.locator("main").boundingBox();
  expect(main?.x).toBeGreaterThanOrEqual(224);
  await page.reload();
  await expect(radio(page, "Expanded")).toBeChecked();
  await expect.poll(() => panelWidth(page)).toBeGreaterThan(200);
});

test("the panel is full height whatever the page length", async ({ page }) => {
  await stubEngine(page, { groups: [], is_admin: false });
  await page.goto("/");
  const viewport = page.viewportSize()?.height ?? 720;
  expect((await panel(page).boundingBox())?.height).toBeCloseTo(viewport, 0);
});

test("narrow screens open the panel from the menu button", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await stubEngine(page, { groups: [], is_admin: false });
  await page.goto("/");
  await expect.poll(() => panelWidth(page)).toBeLessThan(60);
  await expect(modeLabel(page, "Expand on hover")).toBeHidden();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect.poll(() => panelWidth(page)).toBeGreaterThan(200);
});

test("an open narrow panel closes on a page choice or an outside press", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await stubEngine(page, { groups: [], is_admin: false });
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  await menu.click();
  await expect.poll(() => panelWidth(page)).toBeGreaterThan(200);
  await link(page, "Runs").click();
  await expect(page).toHaveURL(/\/runs$/);
  await expect.poll(() => panelWidth(page)).toBeLessThan(60);

  await menu.click();
  await expect.poll(() => panelWidth(page)).toBeGreaterThan(200);
  await page.mouse.click(300, 600);
  await expect.poll(() => panelWidth(page)).toBeLessThan(60);

  await menu.click();
  await expect.poll(() => panelWidth(page)).toBeGreaterThan(200);
  await menu.click();
  await expect.poll(() => panelWidth(page)).toBeLessThan(60);
});

test("the preferences menu shows the initials and the name", async ({
  page,
}) => {
  await stubEngine(page, { groups: [], is_admin: false });
  await page.goto("/");
  await expect(page.locator("summary [aria-hidden='true']")).toHaveText("DE");
  await expect(page.getByText("Dee", { exact: true })).toBeAttached();
});
