import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { ignoreStoredLanguage } from "./live-account";

// Live spec: no stubs. It starts a run of the seeded "Team sign-off" process on the real engine and
// checks what people see. Tasks are found by run id, so runs left by a crash do not matter.
const PASSWORD_FILE = process.env.PROZESSWERK_DEV_PASSWORD_FILE;

// A trace would record the typed password, so tracing stays off for this spec.
test.use({ trace: "off", locale: "en-GB", timezoneId: "Europe/Berlin" });

async function signIn(page: Page, username: string, password: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Username", { exact: true }).fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator("#side-panel")).toBeVisible();
}

// Calls the engine from the page, with the browser's own session.
async function api(
  page: Page,
  method: "GET" | "POST",
  path: string,
  body?: object,
) {
  const result = await page.evaluate(
    async ({ method, path, body, key }) => {
      const response = await fetch(`/api/v1/${path}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          "X-Prozesswerk-Request": "1",
          "Idempotency-Key": key,
        },
        body: body && JSON.stringify(body),
      });
      return { status: response.status, json: await response.json() };
    },
    { method, path, body, key: randomUUID() },
  );
  expect(result.status, `${method} ${path}`).toBe(200);
  return result.json;
}

async function openTask(page: Page, runId: string) {
  const { items } = await api(page, "GET", "tasks?limit=200");
  const task = items.find((item: { run_id: string }) => item.run_id === runId);
  expect(task, "the task of this run").toBeDefined();
  await page.goto(`/tasks/${task.id}`);
}

test("live: a non-admin names and renames a run, and people see input values, step names and local times", async ({
  page,
}) => {
  test.skip(
    !PASSWORD_FILE,
    "set PROZESSWERK_DEV_PASSWORD_FILE to run the live spec",
  );
  const password = readFileSync(PASSWORD_FILE ?? "", "utf8").trim();
  const summary = `Summary ${randomUUID()}`;
  const name = `Live run ${randomUUID().slice(0, 8)}`;

  await ignoreStoredLanguage(page);
  await signIn(page, "jane", password);
  await page
    .getByRole("region", { name: "Start a process" })
    .getByRole("link", { name: "Team sign-off" })
    .click();
  await page.getByLabel("Name (optional)", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Start run", exact: true }).click();
  await page.waitForURL(/\/runs\/[0-9a-f-]{36}$/);
  const run = await api(page, "GET", `runs/${page.url().split("/").pop()}`);

  try {
    await openTask(page, run.id);
    await page.getByRole("textbox").fill(summary);
    await page.getByRole("button", { name: "Draft done", exact: true }).click();
    await expect(page.getByText("Drafted", { exact: true })).toBeVisible();

    await page.goto(`/runs/${run.id}`);
    await expect(
      page.getByRole("heading", { name: "Draft", exact: true }),
    ).toBeVisible();
    await expect(page.getByText(summary, { exact: true })).toBeVisible();
    await expect(page.getByText(name, { exact: true })).toBeVisible();
    const renamed = `${name}, renamed`;
    await page.getByLabel("New name", { exact: true }).fill(renamed);
    await page.getByRole("button", { name: "Save name", exact: true }).click();
    await expect(page.getByText(renamed, { exact: true })).toBeVisible();
    const started = page.locator(`time[datetime="${run.started_at}"]`);
    await expect(started).toHaveText(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+0[12]:00$/,
    );

    await signIn(page, "mary", password);
    // Mary acts in this process but may not start it, so the dashboard does not offer it.
    expect(
      (await api(page, "GET", "definitions?limit=50&startable=true")).items,
    ).toEqual([]);
    await page.goto("/");
    await expect(
      page.getByRole("region", { name: "Start a process" }),
    ).toHaveCount(0);
    const title = renamed;
    await expect(
      page.getByRole("region", { name: "Waiting on you" }),
    ).toContainText(title);
    await page.goto("/runs");
    await expect(
      page.getByRole("link", { name: title, exact: true }),
    ).toHaveAttribute("href", `/runs/${run.id}`);
    await openTask(page, run.id);
    await expect(
      page.getByText("summary from Draft", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText(summary, { exact: true })).toBeVisible();
  } finally {
    await signIn(page, "admin", password);
    await api(page, "POST", `runs/${run.id}/cancel`, {
      reason: "End of the live browser test",
    });
    await api(page, "POST", `runs/${run.id}/archive`);
  }
});
