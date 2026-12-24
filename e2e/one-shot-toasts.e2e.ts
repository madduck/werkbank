import { expect, test, type Page, type Route } from "@playwright/test";

// The one-shot messages: `?done=` on the dashboard and `?signed_out=` on the sign-in page. Each
// must show once and then disappear from the URL. A loop would show many copies.
const ME = {
  id: "u1",
  display_name: "Jane",
  email: null,
  groups: [],
  is_admin: false,
};

/** Answers the dashboard's engine calls with empty lists. */
async function stubEngine(page: Page) {
  await page.route("**/api/v1/**", async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    if (pathname === "/api/v1/auth/me") return json(ME);
    if (pathname === "/api/v1/tasks" || pathname === "/api/v1/runs")
      return json({ items: [], next_cursor: null });
    if (pathname === "/api/v1/definitions")
      return json({ items: [], next_cursor: null });
    return route.fulfill({
      status: 404,
      contentType: "application/problem+json",
      body: '{"type":"about:blank"}',
    });
  });
}

test("a done message from a finished step shows once, then leaves the URL", async ({
  page,
}) => {
  await stubEngine(page);
  await page.goto("/?done=Drafted");
  await expect(page.getByText("Drafted", { exact: true })).toBeVisible();
  await page.waitForTimeout(2000);
  await expect(page.getByText("Drafted", { exact: true })).toHaveCount(1);
  expect(new URL(page.url()).searchParams.has("done")).toBe(false);
});

test("the signed-out message shows once, then leaves the URL", async ({
  page,
}) => {
  await stubEngine(page);
  await page.goto("/login?signed_out=1");
  await expect(
    page.getByText("You have signed out.", { exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(2000);
  await expect(
    page.getByText("You have signed out.", { exact: true }),
  ).toHaveCount(1);
  expect(new URL(page.url()).searchParams.has("signed_out")).toBe(false);
});
