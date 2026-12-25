import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { api, ignoreStoredLanguage, signIn } from "./live-account";

// Live specs: no stubs. They use the administration pages as the seeded `admin`.
const PASSWORD_FILE = process.env.PROZESSWERK_DEV_PASSWORD_FILE;

/**
 * One account for every run of this spec, because accounts cannot be deleted. It is inactive
 * between runs, and its password is new each time.
 */
const USERNAME = "live-admin-check";

// A trace would record the typed passwords, so tracing stays off for this spec.
test.use({ trace: "off", locale: "en-GB" });

test.beforeEach(async ({ page }) => {
  test.skip(
    !PASSWORD_FILE,
    "set PROZESSWERK_DEV_PASSWORD_FILE to run the live spec",
  );
  await ignoreStoredLanguage(page);
  await signIn(page, "admin", readFileSync(PASSWORD_FILE ?? "", "utf8").trim());
});

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

/** Waits for a message and closes it, so that the next one cannot be mistaken for it. */
async function message(page: Page, text: string) {
  const toast = page
    .locator('[role="status"], [role="alert"]')
    .filter({ hasText: text });
  await expect(toast).toBeVisible();
  await toast.getByRole("button").click();
  await expect(toast).toHaveCount(0);
}

test("live: an administrator manages an account and a group", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const group = `Live ${randomUUID().slice(0, 8)}`;
  await page.goto("/admin/users");
  const account = page
    .getByRole("table", { name: "Users and their groups" })
    .getByRole("row")
    .filter({ hasText: USERNAME });
  await expect(
    page.getByRole("table").first().getByRole("row").nth(2),
  ).toBeVisible();

  if ((await account.count()) === 0) {
    await page.getByLabel("Username", { exact: true }).fill(USERNAME);
    await page.getByLabel("Password", { exact: true }).fill(randomUUID());
    await button(page, "Add user").click();
    await message(page, `Created ${USERNAME}.`);
  } else if (await button(page, `Reactivate ${USERNAME}`).count()) {
    // A run that failed leaves the account active.
    await button(page, `Reactivate ${USERNAME}`).click();
    await message(page, `Reactivated ${USERNAME}.`);
  }

  // The same name again is refused, with a reason.
  await page.getByLabel("Username", { exact: true }).fill(USERNAME);
  await page.getByLabel("Password", { exact: true }).fill(randomUUID());
  await button(page, "Add user").click();
  await message(page, "An account with this username exists.");

  await page.getByLabel("Group name").fill(group);
  await button(page, "Add group").click();
  await message(page, `Created group ${group}.`);
  await page.getByLabel("Group name").fill(group);
  await button(page, "Add group").click();
  await message(page, "A group with this name exists.");

  await page
    .getByRole("combobox", { name: `Groups of ${USERNAME}` })
    .fill(group);
  await page.getByRole("option", { name: group, exact: true }).click();
  await message(page, `Added ${USERNAME} to ${group}.`);
  const members = page
    .getByRole("table", { name: "Groups and their members" })
    .getByRole("row")
    .filter({ hasText: group });
  await expect(members).toContainText(USERNAME);

  const password = randomUUID();
  await button(page, `Change password of ${USERNAME}`).click();
  await page.getByLabel(`New password for ${USERNAME}`).fill(password);
  await button(page, "Save password").click();
  await message(page, `Changed the password of ${USERNAME}.`);

  await account.getByRole("button", { name: USERNAME, exact: true }).click();
  const name = page.getByLabel(`Display name of ${USERNAME}`);
  await name.fill(`${USERNAME} renamed`);
  await name.press("Enter");
  await message(page, `Changed the display name of ${USERNAME}.`);
  await button(page, `${USERNAME} renamed`).click();
  await page.getByLabel(`Display name of ${USERNAME} renamed`).fill(USERNAME);
  await page.keyboard.press("Enter");
  await message(page, `Changed the display name of ${USERNAME} renamed.`);

  await button(page, `Delete ${group}`).click();
  await expect(page.getByRole("dialog")).toContainText("1 membership");
  await button(page, "Delete group").click();
  await message(page, `Deleted ${group}.`);
  await expect(members).toHaveCount(0);
  await expect(button(page, "Delete Administrators")).toBeDisabled();

  await button(page, `Deactivate ${USERNAME}`).click();
  await page.getByLabel("Reason, kept with the account").fill("End of test");
  await button(page, "Deactivate").click();
  await message(page, `Deactivated ${USERNAME}.`);
  await expect(button(page, `Reactivate ${USERNAME}`)).toBeVisible();
});

test("live: an administrator inspects a definition, then starts, cancels and archives a run", async ({
  page,
}) => {
  const { items } = await api(page, "GET", "definitions?limit=200");
  const latest = items.find(
    (d: { name: string }) => d.name === "Team sign-off",
  );
  await page.goto("/admin/definitions");
  await page.locator(`a[href="/admin/definitions/${latest.id}"]`).click();
  await expect(
    page.getByRole("heading", {
      name: `Team sign-off · version ${latest.version}`,
    }),
  ).toBeVisible();
  await expect(page.locator('[data-element-id="draft"]').first()).toBeVisible();
  await button(page, "Show BPMN").click();
  await expect(page.locator("pre")).toContainText("team_signoff");
  const download = page.waitForEvent("download");
  await button(page, "Download bundle (.zip)").click();
  expect((await download).suggestedFilename()).toBe(
    `Team sign-off-v${latest.version}.zip`,
  );

  // Only Jane may start this process.
  await button(page, "Start run").click();
  await message(page, "You are not allowed to start this definition.");

  await signIn(page, "jane", readFileSync(PASSWORD_FILE ?? "", "utf8").trim());
  const run = await api(page, "POST", "runs", { definition_id: latest.id });
  await signIn(page, "admin", readFileSync(PASSWORD_FILE ?? "", "utf8").trim());

  await page.goto("/admin/runs");
  const row = page.locator(`a[href="/admin/runs/${run.id}"]`);
  await row.click();
  await expect(
    page.getByRole("heading", { name: `Run ${run.id.slice(0, 8)}` }),
  ).toBeVisible();

  // The draft step does not allow a record by someone else.
  await button(page, "Record as jane").click();
  await page.getByRole("textbox").first().fill("Summary");
  await page.getByLabel("Reason (required)").fill("Jane is away");
  await button(page, "Record for jane").click();
  await message(page, "This step does not allow a proxy record");

  await button(page, "Cancel run").click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Reason, kept in the run history")
    .fill("End of test");
  await dialog.getByRole("button", { name: "Cancel run" }).click();
  await message(page, "Run cancelled.");
  await expect(page.getByText("No open tasks.")).toBeVisible();

  await button(page, "Archive run").click();
  await dialog.getByRole("button", { name: "Archive run" }).click();
  await message(page, "Run archived.");

  await page.goto("/admin/runs");
  // The page has loaded once it lists other runs, or says that there are none.
  await expect(
    page
      .locator('a[href^="/admin/runs/"]')
      .or(page.getByText("No current runs."))
      .first(),
  ).toBeVisible();
  await expect(row).toHaveCount(0);
  await page.getByRole("link", { name: "Archived" }).click();
  await expect(row).toBeVisible();
});
