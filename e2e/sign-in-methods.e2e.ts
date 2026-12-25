import { expect, test, type Page } from "./stubbed";

/** Answers `GET /auth/methods`, or fails it when `methods` is null. */
async function open(
  page: Page,
  methods: { oidc: boolean; local: boolean } | null,
) {
  await page.route("**/api/v1/auth/methods", (route) =>
    methods
      ? route.fulfill({ json: { ...methods, password_min_length: 12 } })
      : route.fulfill({ status: 503, json: { type: "about:blank" } }),
  );
  await page.goto("/login");
}

const sso = (page: Page) =>
  page.getByRole("link", { name: "Sign in with single sign-on" });
const password = (page: Page) => page.getByLabel("Password", { exact: true });

test("offers both methods when the engine enables both", async ({ page }) => {
  await open(page, { oidc: true, local: true });
  await expect(sso(page)).toBeVisible();
  await expect(password(page)).toBeVisible();
});

test("offers only the method that the engine enables", async ({ page }) => {
  await open(page, { oidc: false, local: true });
  await expect(password(page)).toBeVisible();
  await expect(sso(page)).toHaveCount(0);
});

test("says so when no method is enabled, or when it cannot ask", async ({
  page,
}) => {
  await open(page, { oidc: false, local: false });
  await expect(page.getByRole("alert")).toHaveText(/No sign-in method/);

  await page.unrouteAll();
  await open(page, null);
  await expect(page.getByRole("alert")).toHaveText(/Could not reach/);
  await expect(password(page)).toHaveCount(0);
});

for (const [code, message] of [
  ["cancelled", "You cancelled the sign-in."],
  ["refused", /did not accept/],
  ["unavailable", /cannot be reached/],
  ["expired", /took too long/],
  ["something_new", "Sign-in failed. Try again."],
] as const)
  test(`a failed single sign-on as ${code} is explained once, and can be repeated`, async ({
    page,
  }) => {
    await page.route("**/api/v1/auth/methods", (route) =>
      route.fulfill({
        json: { oidc: true, local: false, password_min_length: 12 },
      }),
    );
    await page.goto(`/login?next=%2Fruns&login_error=${code}`);
    await expect(page.getByText(message)).toBeVisible();
    await expect(page).toHaveURL("/login?next=%2Fruns");
    const link = await sso(page).getAttribute("href");
    expect(new URLSearchParams(link!.split("?")[1]).get("return_to")).toBe(
      "/runs",
    );
  });
