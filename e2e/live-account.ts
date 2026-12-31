import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";

/**
 * Shows the interface in the browser's language, whatever language the account stores. The live
 * specs look for English text, and a person may have chosen another language for a dev account.
 * This patches `fetch` in the page. `route.fetch` would print the session cookies when it fails.
 */
export async function ignoreStoredLanguage(page: Page) {
  await page.addInitScript(() => {
    const real = window.fetch;
    window.fetch = async (input, init) => {
      const response = await real(input, init);
      if (!response.ok || !String(input).endsWith("/api/v1/auth/me"))
        return response;
      return Response.json({ ...(await response.json()), locale: null });
    };
  });
}

export async function signIn(page: Page, username: string, password: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Username", { exact: true }).fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator("#side-panel")).toBeVisible();
}

/** Calls the engine from the page, with the browser's own session. */
export async function api(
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

/** The form of a task. The page of the run also has a field for a new name. */
export const taskField = (page: Page) =>
  page.getByRole("region", { name: "Steps" }).getByRole("textbox");

/** Opens the signed-in user's task in a run. */
export async function openTask(page: Page, runId: string) {
  const { items } = await api(page, "GET", "tasks?limit=200");
  const task = items.find((item: { run_id: string }) => item.run_id === runId);
  expect(task, "the task of this run").toBeDefined();
  await page.goto(`/tasks/${task.id}`);
}
