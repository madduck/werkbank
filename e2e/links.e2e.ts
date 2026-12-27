import { expect, test } from "./stubbed";

const URL_VALUE = "https://example.org/report?version=2";

test("a link from an earlier step opens safely, and a refused link is explained", async ({
  page,
}) => {
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    if (path === "/tasks/t1")
      return route.fulfill({
        json: {
          id: "t1",
          run_id: "r1",
          activation_id: "a1",
          step_id: "review",
          step_name: "Review",
          action_label: "Send",
          done_label: null,
          status: "waiting",
          deadline_at: null,
          unapproved: null,
          can_block: false,
          can_abstain: false,
          head_seq: 3,
          form: {
            type: "object",
            properties: {
              reply: {
                type: "string",
                format: "uri",
                maxLength: 2048,
                title: "Your document",
              },
            },
          },
          inputs: [
            { step: "draft", field: "report" },
            { step: "draft", field: "note" },
          ],
          candidates: {},
        },
      });
    if (path === "/runs/r1/deliverables")
      return route.fulfill({
        json: {
          steps: { draft: { report: URL_VALUE, note: "https://example.org" } },
          names: { draft: "Draft" },
          labels: { draft: {} },
          links: { draft: ["report"] },
          head_seq: 3,
        },
      });
    if (path === "/tasks/t1/submissions")
      return route.fulfill({
        status: 422,
        json: { type: "about:blank", fields: { reply: "format" } },
      });
    return route.fulfill({ status: 404, json: { type: "about:blank" } });
  });
  await page.goto("/tasks/t1");

  const inputs = page.getByRole("region").getByRole("link");
  await expect(inputs).toHaveCount(1);
  await expect(inputs).toHaveText(URL_VALUE);
  await expect(inputs).toHaveAttribute("href", URL_VALUE);
  await expect(inputs).toHaveAttribute("rel", "noopener noreferrer");

  const reply = page.getByLabel("Your document");
  await expect(reply).toHaveAttribute("type", "url");
  await reply.fill("http://example.org/");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/starts with https/)).toBeVisible();
});
