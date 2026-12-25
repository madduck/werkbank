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

/** Stops the page's clock, so a toast goes only when the test lets its time pass. */
async function open(page: Page, path: string) {
  await stubEngine(page);
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await page.goto(path);
}

for (const [what, path, parameter, message] of [
  ["a done message from a finished step", "/?done=Drafted", "done", "Drafted"],
  [
    "the signed-out message",
    "/login?signed_out=1",
    "signed_out",
    "You have signed out.",
  ],
])
  test(`${what} shows once, then leaves the URL`, async ({ page }) => {
    await open(page, path);
    const shown = page.getByText(message, { exact: true });
    await expect(shown).toBeVisible();
    await expect
      .poll(() => new URL(page.url()).searchParams.has(parameter))
      .toBe(false);
    await page.clock.runFor(2000);
    await expect(shown).toHaveCount(1);
  });

/**
 * Lets the default five seconds of a toast pass until it is gone. Returns whether it fell, which is
 * the only animation here that rotates.
 */
async function expire(page: Page): Promise<boolean> {
  const rotations: string[] = [];
  await page.exposeFunction("rotates", (frames: string) =>
    rotations.push(frames),
  );
  await page.addInitScript(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const text = JSON.stringify(frames);
      const { duration } = options as KeyframeAnimationOptions;
      // With reduced motion, Svelte still sets the last frame, but in no time.
      if (duration && text.includes("rotate("))
        (window as unknown as { rotates(text: string): void }).rotates(text);
      return animate.call(this, frames, options);
    };
  });
  await open(page, "/?done=Drafted");
  const toast = page.getByRole("status").filter({ hasText: "Drafted" });
  await expect(toast).toBeVisible();
  await page.clock.runFor(4900);
  await expect(toast).toHaveCount(1);
  expect(rotations).toEqual([]);
  await page.clock.runFor(200);
  await expect(toast).toHaveCount(0);
  return rotations.length > 0;
}

test("a toast that times out falls away after its time", async ({ page }) => {
  expect(await expire(page)).toBe(true);
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("a toast that times out leaves at once, without the fall", async ({
    page,
  }) => {
    expect(await expire(page)).toBe(false);
  });
});
