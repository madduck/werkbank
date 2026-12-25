import { expect, test } from "@playwright/test";

test("settings come from the account, changes are saved, and sign-out clears them", async ({
  page,
}) => {
  const saved: unknown[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const json = (body: unknown) => route.fulfill({ json: body });
    if (pathname === "/api/v1/auth/me")
      return json({
        id: "u1",
        display_name: "Jane",
        email: null,
        groups: [],
        is_admin: false,
        has_local_password: false,
        locale: "de-CH",
      });
    if (pathname === "/api/v1/auth/me/preferences/werkbank") {
      if (request.method() === "PATCH") {
        expect(request.headers()["x-prozesswerk-request"]).toBe("1");
        saved.push(request.postDataJSON());
      }
      return json({ theme: "light" });
    }
    if (pathname === "/api/v1/auth/logout")
      return route.fulfill({ status: 204 });
    return json({ items: [], next_cursor: null });
  });

  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("lang", "de");
  await expect(html).toHaveAttribute("data-theme", "light");

  await page.locator("header summary").click();
  await page.getByLabel("Design").selectOption("midnight");
  await expect(html).toHaveAttribute("data-theme", "midnight");
  await expect.poll(() => saved).toEqual([{ theme: "midnight" }]);

  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(html).toHaveAttribute("lang", "en");
  expect(
    await page.evaluate(() => localStorage.getItem("werkbank-theme")),
  ).toBeNull();
});
