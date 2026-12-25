import { expect, test } from "@playwright/test";

// Starting a process whose start form picks one person. The engine is stubbed.
const DEFINITION = {
  id: "d1",
  name: "Assign work",
  version: 1,
  bundle_hash: "a".repeat(64),
  start_kind: "group",
  start_ref: "board",
  participants: { board: "group" },
  start_form: {
    type: "object",
    required: ["responsible"],
    properties: {
      responsible: {
        type: "array",
        title: "Person responsible",
        minItems: 1,
        maxItems: 1,
        items: { type: "string", maxLength: 36 },
        "x-pw-people": "board",
      },
    },
  },
  candidates: {
    responsible: [
      { id: "u-1", display_name: "Ada" },
      { id: "u-2", display_name: "Grace" },
    ],
  },
};

test("the starter picks the person responsible", async ({ page }) => {
  let started: unknown = null;
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/v1", "");
    if (path === "/definitions/d1") return route.fulfill({ json: DEFINITION });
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
      started = request.postDataJSON();
      return route.fulfill({
        status: 422,
        json: { type: "about:blank", fields: { responsible: "not_member" } },
      });
    }
    return route.fulfill({ status: 404, json: { type: "about:blank" } });
  });

  await page.goto("/start/d1");
  const people = page.getByLabel("Person responsible");
  await expect(people.getByRole("option")).toHaveText([
    "Choose…",
    "Ada",
    "Grace",
  ]);
  await people.selectOption({ label: "Grace" });
  await page.getByRole("button", { name: "Start run" }).click();

  await expect(
    page.getByText("Someone chosen here is no longer available."),
  ).toBeVisible();
  expect(started).toEqual({
    definition_id: "d1",
    kickoff: { responsible: ["u-2"] },
  });
  await expect(people).toHaveValue("u-2");
});
