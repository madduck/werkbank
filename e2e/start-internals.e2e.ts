import { expect, test } from "./stubbed";

// Starting a process whose start form has defaults and an Internals section. The engine is stubbed.
const DEFINITION = {
  id: "d1",
  name: "Order",
  version: 1,
  bundle_hash: "a".repeat(64),
  start_kind: "group",
  start_ref: "board",
  participants: { board: "group" },
  start_form: {
    type: "object",
    required: ["code"],
    properties: {
      note: { type: "string", maxLength: 20, default: "hello" },
      code: { type: "string", maxLength: 20, "x-pw-internal": true },
      ledger: {
        type: "string",
        maxLength: 20,
        default: "main",
        "x-pw-read-only": true,
        "x-pw-internal": true,
      },
    },
  },
  candidates: {},
};

test.use({ viewport: { width: 360, height: 800 } });

for (const theme of ["dark", "light", "midnight"]) {
  test(`Internals opens for a field that needs attention, in ${theme}`, async ({
    page,
  }) => {
    const started: unknown[] = [];
    await page.addInitScript(
      (id) => localStorage.setItem("werkbank-theme", id),
      theme,
    );
    await page.route("**/api/v1/**", async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname.replace("/api/v1", "");
      if (path === "/definitions/d1")
        return route.fulfill({ json: DEFINITION });
      if (path === "/auth/me")
        return route.fulfill({
          json: {
            id: "u-1",
            display_name: "Ada",
            email: null,
            groups: [],
            is_admin: false,
          },
        });
      if (path === "/runs" && request.method() === "POST") {
        started.push(request.postDataJSON().kickoff);
        return route.fulfill({
          status: 422,
          json: { type: "about:blank", fields: { code: "maxLength" } },
        });
      }
      return route.fulfill({ status: 404, json: { type: "about:blank" } });
    });

    await page.goto("/start/d1");
    const start = page.getByRole("button", { name: "Start run" });
    const title = page.getByText("Internals", { exact: true });
    const code = page.getByLabel(/^code/);
    await expect(title).toBeVisible();
    await expect(code).toBeHidden();

    // The browser stops an empty required field, which must not stay hidden.
    await start.click();
    await expect(code).toBeVisible();
    expect(started).toEqual([]);
    await expect(page.getByLabel("ledger")).toBeDisabled();
    await expect(page.getByLabel("ledger")).toHaveValue("main");

    // A refusal by the engine opens the section as well.
    await code.fill("c");
    await title.click();
    await expect(code).toBeHidden();
    await start.click();
    await expect(code).toBeFocused();
    expect(started).toEqual([{ note: "hello", code: "c", ledger: "main" }]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
