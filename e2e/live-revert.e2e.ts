import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { api, ignoreStoredLanguage, openTask, signIn } from "./live-account";

// Live spec: no stubs. It needs the seeded "Team sign-off" process.
const PASSWORD_FILE = process.env.PROZESSWERK_DEV_PASSWORD_FILE;

// A trace would record the typed password, so tracing stays off for this spec.
test.use({ trace: "off", locale: "en-GB" });

test("live: work goes back, starts from the earlier answers, and that can be undone", async ({
  page,
}) => {
  test.skip(
    !PASSWORD_FILE,
    "set PROZESSWERK_DEV_PASSWORD_FILE to run the live spec",
  );
  test.setTimeout(90_000);
  const password = readFileSync(PASSWORD_FILE ?? "", "utf8").trim();
  const summary = `Summary ${randomUUID()}`;
  await ignoreStoredLanguage(page);
  await signIn(page, "jane", password);
  const { items } = await api(page, "GET", "definitions?startable=true");
  const definition = items.find(
    (d: { name: string }) => d.name === "Team sign-off",
  );
  const run = await api(page, "POST", "runs", { definition_id: definition.id });
  const step = (at: Page, name: string) =>
    at
      .getByRole("region", { name: "Steps" })
      .getByRole("listitem")
      .filter({ hasText: name });
  const dialog = page.getByRole("dialog");

  try {
    await openTask(page, run.id);
    await page.getByRole("textbox").fill(summary);
    await page.getByRole("button", { name: "Draft done", exact: true }).click();
    await expect(page.getByText("Drafted", { exact: true })).toBeVisible();

    // Mary is asked to sign, finds a mistake and sends it back.
    await signIn(page, "mary", password);
    await page.goto(`/runs/${run.id}`);
    await page.getByRole("button", { name: "Send back to Draft…" }).click();
    await expect(dialog).toContainText("These steps are undone too: Sign-off.");
    const confirm = dialog.getByRole("button", { name: "Send back" });
    await expect(confirm).toBeDisabled();
    await dialog.getByLabel(/^Reason/).fill("The total is missing");
    await confirm.click();
    await expect(page.getByText("The run was sent back.")).toBeVisible();
    await expect(
      page.getByText("mary sent the run back to Draft."),
    ).toBeVisible();
    await expect(step(page, "Sign-off").first()).toContainText("Undone");

    // A slip: she undoes it, and her task waits again. Then she means it.
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(dialog).toContainText("continues as it was before");
    await dialog.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(page.getByText("mary undid this.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign-off" })).toBeVisible();
    await page.getByRole("button", { name: "Send back to Draft…" }).click();
    await dialog.getByLabel(/^Reason/).fill("The total is missing");
    await confirm.click();
    await expect(page.getByRole("link", { name: "Sign-off" })).toHaveCount(0);

    // Ben sees that it went back, but not why.
    await signIn(page, "ben", password);
    await page.goto(`/runs/${run.id}`);
    await expect(
      page.getByText("mary sent the run back to Draft.").first(),
    ).toBeVisible();
    await expect(page.getByText("The total is missing")).toHaveCount(0);

    // Jane reads why, and starts from what she wrote.
    await signIn(page, "jane", password);
    await openTask(page, run.id);
    await expect(page.getByText("mary sent this back")).toBeVisible();
    await expect(page.getByText("The total is missing")).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveValue(summary);
    await page.getByRole("textbox").fill(`${summary}, total 100`);
    await page.getByRole("button", { name: "Draft done", exact: true }).click();
    await expect(page.getByText("Drafted", { exact: true })).toBeVisible();

    // Now only an administrator can undo it, with a reason.
    await signIn(page, "mary", password);
    await page.goto(`/runs/${run.id}`);
    await expect(page.getByRole("link", { name: "Sign-off" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Undo", exact: true }),
    ).toHaveCount(0);
    await signIn(page, "admin", password);
    await page.goto(`/runs/${run.id}`);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(dialog).toContainText("no longer counts: Draft.");
    await dialog.getByLabel(/^Reason/).fill("The first version was right");
    await dialog.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(page.getByText("admin undid this.")).toBeVisible();
    const { mismatches } = await api(page, "GET", `runs/${run.id}/replay`);
    expect(mismatches).toEqual([]);
  } finally {
    await signIn(page, "admin", password);
    await api(page, "POST", `runs/${run.id}/cancel`, {
      reason: "End of the live browser test",
    });
    await api(page, "POST", `runs/${run.id}/archive`);
  }
});
