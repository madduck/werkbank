import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { ignoreStoredLanguage } from "./live-account";

// Live smoke test: no stubs. It signs in as a seeded local account on the real engine
// (127.0.0.1:8002, see README) and checks the signed-in dashboard and the update socket.
// PROZESSWERK_DEV_PASSWORD_FILE must name the engine's .dev/password file. The password is
// read here and never logged.
const PASSWORD_FILE = process.env.PROZESSWERK_DEV_PASSWORD_FILE;

// A trace would record the typed password, so tracing stays off for this spec.
test.use({ trace: "off", locale: "en-GB" });

test("live: jane signs in on the real engine and the update socket stays open", async ({
  page,
}) => {
  test.skip(
    !PASSWORD_FILE,
    "set PROZESSWERK_DEV_PASSWORD_FILE to run the live spec",
  );
  const password = readFileSync(PASSWORD_FILE ?? "", "utf8").trim();

  // The header shows the socket state, and the wire check below catches errors and closes. The
  // socket opens after sign-in, so listen before signing in: the browser must not report an error
  // or close it.
  const problems: string[] = [];
  const sockets: string[] = [];
  page.on("websocket", (ws) => {
    if (!ws.url().endsWith("/api/v1/updates")) return;
    sockets.push(ws.url());
    ws.on("socketerror", (error) => problems.push(error));
    ws.on("close", () => problems.push("socket closed"));
  });

  await ignoreStoredLanguage(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("Username", { exact: true }).fill("jane");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await expect(page.locator("#side-panel")).toBeVisible();
  await expect(
    page.getByText("Live updates: Connected", { exact: true }),
  ).toBeVisible();

  // A refused handshake fails at once, so 1.5 s without a problem is the signal.
  await new Promise((resolve) => setTimeout(resolve, 1500));
  expect(sockets).toHaveLength(1);
  expect(problems).toEqual([]);
});
