import { expect, test, type Page } from "./stubbed";

// Live spec: the deployed "Team sign-off" process has no diagram positions, so the viewer must
// generate a layout for it. The stored file is not changed.
const PASSWORD = process.env.PROZESSWERK_DB_SEED_PASSWORD ?? "";

test.use({ trace: "off" });

async function signIn(page: Page, username: string, password: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Username", { exact: true }).fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator("#side-panel")).toBeVisible();
}

test("live: a process without diagram positions is drawn with a generated layout", async ({
  page,
}) => {
  test.skip(!PASSWORD, "set PROZESSWERK_DB_SEED_PASSWORD to run the live spec");
  await signIn(page, "admin", PASSWORD);
  await page.goto("/admin/definitions");
  await page
    .locator("li", { hasText: "Team sign-off" })
    .first()
    .getByRole("link", { name: "Inspect or start" })
    .click();
  await expect(page.locator(".djs-element").first()).toBeAttached({
    timeout: 20_000,
  });
  await expect(page.locator(".djs-connection").first()).toBeAttached();
  await expect(page.getByText("The diagram could not be shown")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Download bundle (.zip)" }),
  ).toBeVisible();
});
