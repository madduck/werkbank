import { expect, test, type Page, type Route } from "./stubbed";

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
      [
        "/api/v1/tasks",
        "/api/v1/activations",
        "/api/v1/runs",
        "/api/v1/definitions",
      ].includes(pathname)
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

// The computed background of a mode label; a highlight is not transparent.
const background = (loc: ReturnType<Page["locator"]>) =>
  loc.evaluate((el) => getComputedStyle(el).backgroundColor);
const TRANSPARENT = "rgba(0, 0, 0, 0)";

test("expand on hover overlays the page and pulls back in", async ({
  page,
}) => {
  await stubEngine(page, { groups: ["Designers"], is_admin: false });
  await page.goto("/");
  await expect(radio(page, "Expand on hover")).toBeChecked();
  const pageLeft = await page.locator("main").boundingBox();
  expect(await panelWidth(page)).toBeLessThan(60);
  await expect
    .poll(() => background(modeLabel(page, "Expand on hover")))
    .toBe(TRANSPARENT);
  await panel(page).hover();
  await expect.poll(() => panelWidth(page)).toBeGreaterThan(200);
  await expect
    .poll(() => background(modeLabel(page, "Expand on hover")))
    .not.toBe(TRANSPARENT);
  // The page does not move when the panel opens.
  expect((await page.locator("main").boundingBox())?.x).toBe(pageLeft?.x);
  await link(page, "Processes").click();
  await expect(page).toHaveURL(/\/definitions$/);
  await page.mouse.move(600, 400);
  await expect.poll(() => panelWidth(page)).toBeLessThan(60);
});

test("collapsed shows the collapsed icon and no highlight", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("werkbank-side-panel-mode", "collapsed"),
  );
  await stubEngine(page, { groups: [], is_admin: false });
  await page.goto("/");
  await expect(modeLabel(page, "Collapsed")).toBeVisible();
  await expect(modeLabel(page, "Expand on hover")).toBeHidden();
  await expect(modeLabel(page, "Expanded")).toBeHidden();
  await expect(modeLabel(page, "Collapsed")).not.toHaveClass(/bg-accent/);
  await panel(page).hover();
  await page.waitForTimeout(300);
  await expect(modeLabel(page, "Collapsed")).not.toHaveClass(/bg-accent/);
  expect(await panelWidth(page)).toBeLessThan(60);
  // Clicking the collapsed icon opens the pane and offers the other modes. The icon is highlighted
  // only while the pane is open.
  await modeLabel(page, "Collapsed").click();
  await expect.poll(() => panelWidth(page)).toBeGreaterThan(200);
  await expect(modeLabel(page, "Collapsed")).toHaveClass(/bg-accent/);
  await expect(modeLabel(page, "Expand on hover")).toBeVisible();
  // The pane is open only while the mouse is on it.
  await page.mouse.move(600, 400);
  await expect.poll(() => panelWidth(page)).toBeLessThan(60);
  await expect(modeLabel(page, "Collapsed")).not.toHaveClass(/bg-accent/);
  await modeLabel(page, "Collapsed").click();
  await expect.poll(() => panelWidth(page)).toBeGreaterThan(200);
  await modeLabel(page, "Expand on hover").click();
  await expect(radio(page, "Expand on hover")).toBeChecked();
  await page.mouse.move(600, 400);
  await expect.poll(() => panelWidth(page)).toBeLessThan(60);
});

test("the hover icon keeps its height and stays centred across modes", async ({
  page,
}) => {
  await stubEngine(page, { groups: [], is_admin: true });
  await page.goto("/");
  const measure = async (mode: string, icon: string) => {
    await page.evaluate(
      (m) => localStorage.setItem("werkbank-side-panel-mode", m),
      mode,
    );
    await page.mouse.move(600, 400);
    await page.reload();
    await expect(modeLabel(page, icon)).toBeVisible();
    const box = await modeLabel(page, icon).boundingBox();
    const pane = await panel(page).boundingBox();
    return {
      top: box?.y,
      centre: (box?.x ?? 0) + (box?.width ?? 0) / 2 - (pane?.x ?? 0),
      paneCentre: (pane?.width ?? 0) / 2,
    };
  };
  const collapsed = await measure("collapsed", "Collapsed");
  const hover = await measure("hover", "Expand on hover");
  const expanded = await measure("expanded", "Expand on hover");
  expect(hover.top).toBeCloseTo(collapsed.top ?? 0, 0);
  expect(expanded.top).toBeCloseTo(collapsed.top ?? 0, 0);
  // The panel border makes the centres differ by subpixels.
  for (const m of [collapsed, hover, expanded])
    expect(Math.abs(m.centre - m.paneCentre)).toBeLessThan(1);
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
