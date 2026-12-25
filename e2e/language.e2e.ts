import { expect, test } from "@playwright/test";

// The browser asks for German, so the UI starts in German without any saved choice.
test.use({ locale: "de-DE" });

test("follows the browser language, and the switcher overrides it", async ({
  page,
}) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Anmelden" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");

  await page.getByText("Einstellungen", { exact: true }).click();
  await page.getByLabel("Sprache").selectOption("en");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  // The choice is kept across a reload.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  // Back to the browser's language.
  await page.getByText("Preferences", { exact: true }).click();
  await page.getByLabel("Language").selectOption("");
  await expect(page.getByRole("heading", { name: "Anmelden" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
});
