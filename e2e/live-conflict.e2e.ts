import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { api, ignoreStoredLanguage, openTask, signIn } from "./live-account";

// Live specs: no stubs. They need the seeded "Team sign-off" process.
const PASSWORD_FILE = process.env.PROZESSWERK_DEV_PASSWORD_FILE;

// A trace would record the typed password, so tracing stays off for this spec.
test.use({ trace: "off", locale: "en-GB" });

test.beforeEach(async ({ page }) => {
  test.skip(
    !PASSWORD_FILE,
    "set PROZESSWERK_DEV_PASSWORD_FILE to run the live spec",
  );
  await ignoreStoredLanguage(page);
});

const password = () => readFileSync(PASSWORD_FILE ?? "", "utf8").trim();

test("live: an outdated submission is refused, keeps its values and can be sent again", async ({
  page,
}) => {
  const summary = `Summary ${randomUUID()}`;
  await signIn(page, "jane", password());
  const { items } = await api(page, "GET", "definitions?startable=true");
  const definition = items.find(
    (d: { name: string }) => d.name === "Team sign-off",
  );
  const run = await api(page, "POST", "runs", { definition_id: definition.id });

  try {
    await openTask(page, run.id);
    await page.getByRole("textbox").fill(summary);
    // A rename records an event, so the revision that this page has read is outdated.
    await api(page, "POST", `runs/${run.id}/name`, { name: "Live conflict" });

    await page.getByRole("button", { name: "Draft done", exact: true }).click();
    await expect(page.getByText(/moved on while you worked/)).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveValue(summary);

    await page.getByRole("button", { name: "Draft done", exact: true }).click();
    await expect(page.getByText("Drafted", { exact: true })).toBeVisible();
  } finally {
    await signIn(page, "admin", password());
    await api(page, "POST", `runs/${run.id}/cancel`, {
      reason: "End of the live browser test",
    });
    await api(page, "POST", `runs/${run.id}/archive`);
  }
});

test("live: signing out ends the session", async ({ page }) => {
  await signIn(page, "jane", password());
  await page.locator("header summary").click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByText("You have signed out.")).toBeVisible();

  const status = await page.evaluate(
    async () => (await fetch("/api/v1/auth/me")).status,
  );
  expect(status).toBe(401);
  await page.goto("/runs");
  await expect(page).toHaveURL(/\/login\?next=%2Fruns/);
});
