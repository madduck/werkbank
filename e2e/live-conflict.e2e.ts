import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  api,
  ignoreStoredLanguage,
  openTask,
  signIn,
  taskField,
} from "./live-account";

// Live specs: no stubs. They need the seeded "Team sign-off" process.
const PASSWORD = process.env.PROZESSWERK_DB_SEED_PASSWORD ?? "";

// A trace would record the typed password, so tracing stays off for this spec.
test.use({ trace: "off", locale: "en-GB" });

test.beforeEach(async ({ page }) => {
  test.skip(!PASSWORD, "set PROZESSWERK_DB_SEED_PASSWORD to run the live spec");
  await ignoreStoredLanguage(page);
});

const password = () => PASSWORD;

test("live: an outdated submission is refused, keeps its values and can be sent again", async ({
  page,
}) => {
  // With the update socket, the page would read the new revision before the submission.
  await page.routeWebSocket("**/api/v1/updates", () => {});
  const summary = `Summary ${randomUUID()}`;
  await signIn(page, "jane", password());
  const { items } = await api(page, "GET", "definitions?startable=true");
  const definition = items.find(
    (d: { name: string }) => d.name === "Team sign-off",
  );
  const run = await api(page, "POST", "runs", { definition_id: definition.id });

  try {
    await openTask(page, run.id);
    await taskField(page).fill(summary);
    // A rename records an event, so the revision that this page has read is outdated.
    await api(page, "POST", `runs/${run.id}/name`, { name: "Live conflict" });

    await page.getByRole("button", { name: "Draft done", exact: true }).click();
    await expect(page.getByText(/moved on while you worked/)).toBeVisible();
    await expect(taskField(page)).toHaveValue(summary);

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
