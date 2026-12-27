import { expect, test, type Page } from "@playwright/test";
import { api, ignoreStoredLanguage } from "./live-account";

// Live specs: the real engine with a mock identity provider, which is the engine's scripts/sso.py.
// The provider has its own sign-in page on https://localhost:8004, with its own certificate.
test.use({ trace: "off", locale: "en-GB", ignoreHTTPSErrors: true });

test.beforeEach(async ({ page }) => {
  test.skip(
    !process.env.PROZESSWERK_MOCK_SSO,
    "set PROZESSWERK_MOCK_SSO=1 when the engine runs scripts.sso",
  );
  await ignoreStoredLanguage(page);
});

/** Goes to the provider from the sign-in page. One account serves every run of this spec. */
async function openProvider(page: Page, path: string) {
  await page.goto(path);
  await link(page).click();
  await expect(
    page.getByRole("heading", { name: "Mock identity provider" }),
  ).toBeVisible();
  await page.getByLabel("Account", { exact: true }).fill("live-sso");
  await page.getByLabel("Name", { exact: true }).fill("Ada Single");
}

const link = (page: Page) =>
  page.getByRole("link", { name: "Sign in with single sign-on" });

/** Makes the next request refresh the session, as after five minutes. */
const expire = (page: Page) =>
  page.context().clearCookies({ name: "__Host-pw-access" });

test("live: single sign-on opens the page asked for, renews the session and ends it", async ({
  page,
  baseURL,
}) => {
  await openProvider(page, "/runs?team=Finance");
  const callback = new URL(page.url()).searchParams.get("redirect_uri");
  expect(callback).toBe(`${baseURL}/api/v1/auth/callback`);
  await page
    .getByLabel("Groups, separated by commas")
    .fill("Auditors, No such group");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/runs?team=Finance");
  await expect(page.locator("header summary")).toContainText("Ada Single");
  // Nothing of the exchange stays in the address or in reach of scripts.
  expect(await page.evaluate(() => document.cookie)).toBe("");
  expect((await api(page, "GET", "auth/me")).groups).toEqual(["Auditors"]);

  // The password belongs to the provider, so it cannot be changed here.
  await page.locator("header summary").click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Change password" })).toHaveCount(
    0,
  );

  // A refresh takes the groups from the provider again.
  await expire(page);
  await page.reload();
  await expect(page.locator("#side-panel")).toBeVisible();
  expect((await api(page, "GET", "auth/me")).groups).toEqual([]);

  await page.locator("header summary").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(link(page)).toBeVisible();
  await page.goto("/runs");
  await expect(page).toHaveURL(/\/login\?next=%2Fruns$/);
});

test("live: an account that the provider has disabled is signed out at the next refresh", async ({
  page,
}) => {
  await openProvider(page, "/runs");
  await page.getByLabel(/Refuse a refresh/).check();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/runs");
  await expect(page.locator("#side-panel")).toBeVisible();
  await expire(page);
  await page.reload();
  await expect(page).toHaveURL(/\/login\?next=%2Fruns$/);
});

test("live: cancelling at the provider leads back to the sign-in page, which still knows the way", async ({
  page,
}) => {
  await openProvider(page, "/runs");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("You cancelled the sign-in.")).toBeVisible();
  await expect(page).toHaveURL("/login?next=%2Fruns");

  await link(page).click();
  await page.getByLabel("Account", { exact: true }).fill("live-sso");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/runs");
});
