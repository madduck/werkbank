import { expect, test, type Page } from "./stubbed";
import { de } from "../src/lib/i18n/de";
import { en, type MessageKey } from "../src/lib/i18n/en";

// The designer and the webhook pages in German. The engine is stubbed.
test.use({ locale: "de-DE", viewport: { width: 1400, height: 1000 } });

/** English texts that German translates differently, so none of them may show. */
const german = new Set<string>(Object.values(de));
const ENGLISH = new Set<string>(
  (Object.keys(en) as MessageKey[])
    .map((key) => en[key])
    .filter((text) => !text.includes("{") && !german.has(text)),
);

/** Every text, label, tooltip and placeholder on the page that is still English. */
async function english(page: Page): Promise<string[]> {
  const shown = await page.evaluate(() => {
    const found: string[] = [];
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    while (walker.nextNode()) found.push(walker.currentNode.textContent ?? "");
    for (const element of document.querySelectorAll("*"))
      for (const name of ["aria-label", "title", "placeholder"])
        found.push(element.getAttribute(name) ?? "");
    return found.map((text) => text.replace(/\s+/g, " ").trim());
  });
  return shown.filter((text) => ENGLISH.has(text));
}

async function stub(page: Page) {
  const replies: Record<string, unknown> = {
    "/auth/me": {
      id: "u1",
      display_name: "Jane",
      email: null,
      groups: ["Designers"],
      is_admin: false,
      has_local_password: false,
      locale: null,
    },
    "/auth/me/preferences/werkbank": {},
    "/directory": { people: [], groups: [{ name: "Finance", members: [] }] },
    "/webhooks": {
      items: [
        {
          name: "ledger",
          description: "",
          url: "https://example.org/hook",
          process: null,
          bearer: { value: null },
          headers: [{ name: "x-key", value: null, secret: true }],
          query: [{ name: "team", value: "books", secret: false }],
          used_by: [],
        },
      ],
      next_cursor: null,
    },
  };
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    if (path === "/definitions/validate")
      return route.fulfill({
        status: 422,
        json: { type: "https://prozesswerk.example/problems/actor_count" },
      });
    return route.fulfill({
      json: replies[path] ?? { items: [], next_cursor: null },
    });
  });
}

test("the process designer is in German, and its tools follow a change of language", async ({
  page,
}) => {
  await stub(page);
  await page.goto("/definitions");
  await page.getByRole("link", { name: "Neuer Prozess" }).click();
  await expect(
    page.getByText("Wähle, wer diesen Schritt erledigt."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Beteiligte hinzufügen" }).click();
  await page.getByLabel("Beteiligte 1: Art").selectOption("Personenliste");
  await page.getByRole("button", { name: "Webhook hinzufügen" }).click();
  const events = page.getByRole("combobox", {
    name: "Ereignisse",
    exact: true,
  });
  await events.fill("StepCompleted");
  await page
    .getByRole("option", {
      name: "StepCompleted · Erster Schritt",
      exact: true,
    })
    .click();
  await page.keyboard.press("Escape");
  expect(await english(page)).toEqual([]);

  // A new process has German names, which the designer can change.
  await page.locator('[data-element-id="first_step"]').click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
    "Erster Schritt",
  );
  await expect(page.getByTitle("Endereignis anhängen")).toBeVisible();
  await page.getByRole("button", { name: "Ergebnis hinzufügen" }).click();
  expect(await english(page)).toEqual([]);

  await page.getByRole("button", { name: "Formular bearbeiten…" }).click();
  await page.getByRole("button", { name: "Feld hinzufügen" }).click();
  const dialog = page.getByRole("dialog");
  for (const kind of ["Datum oder Uhrzeit", "Link", "Dezimalzahl", "Auswahl"]) {
    await dialog.getByLabel("Feldtyp").selectOption(kind);
    expect(await english(page), kind).toEqual([]);
  }
  await dialog.getByLabel("Feldtyp").selectOption("Datum oder Uhrzeit");
  await dialog.getByLabel("Abfragen").selectOption("Datum und Uhrzeit");
  await dialog
    .getByLabel("Vorgeschlagenes Datum")
    .selectOption("Nächster Wochentag");
  await expect(dialog.locator('option[value="sunday"]')).toHaveText("Sonntag");
  expect(await english(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Abbrechen" }).click();

  await page.locator("header summary").click();
  await page.getByLabel("Sprache").selectOption("en");
  await expect(page.getByRole("button", { name: "Create task" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Create end event" }),
  ).toBeVisible();
});

test("the webhook pages are in German", async ({ page }) => {
  await stub(page);
  await page.goto("/webhooks");
  await page.getByRole("button", { name: "ledger ändern" }).click();
  await expect(page.getByLabel("Header 1").getByLabel("Name")).toHaveValue(
    "x-key",
  );
  await page.getByLabel("Adresse").fill("https://example.net/hook");
  await expect(page.getByText(/anderer Host oder Port/)).toBeVisible();
  expect(await english(page)).toEqual([]);

  await page.getByRole("button", { name: "ledger löschen" }).click();
  await expect(page.getByRole("dialog")).toContainText("ledger löschen?");
  expect(await english(page)).toEqual([]);
});
