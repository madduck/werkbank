import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

// Live spec: the deployed "Team sign-off" process has no diagram positions, so the viewer must
// generate a layout for it. The stored file is not changed.
const PASSWORD_FILE = process.env.PROZESSWERK_DEV_PASSWORD_FILE;

test.use({ trace: "off" });

async function signIn(page: Page, username: string, password: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Username", { exact: true }).fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Sign out", exact: true }),
  ).toBeVisible();
}

test("live: a process without diagram positions is drawn with a generated layout", async ({
  page,
}) => {
  test.skip(
    !PASSWORD_FILE,
    "set PROZESSWERK_DEV_PASSWORD_FILE to run the live spec",
  );
  await signIn(page, "admin", readFileSync(PASSWORD_FILE ?? "", "utf8").trim());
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
