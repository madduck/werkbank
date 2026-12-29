import { expect, test } from "@playwright/test";
import { ignoreStoredLanguage } from "./live-account";

// Live smoke test: no stubs. It signs in as a seeded local account on the real engine
// (127.0.0.1:8002, see README) and checks the signed-in dashboard and the update socket.
// PROZESSWERK_DB_SEED_PASSWORD must hold the password from the engine's env.example. It is
// never logged.
const PASSWORD = process.env.PROZESSWERK_DB_SEED_PASSWORD ?? "";

// A trace would record the typed password, so tracing stays off for this spec.
test.use({ trace: "off", locale: "en-GB" });

test("live: jane signs in on the real engine and the update socket stays open", async ({
  page,
}) => {
  test.skip(!PASSWORD, "set PROZESSWERK_DB_SEED_PASSWORD to run the live spec");
  const password = PASSWORD;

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
