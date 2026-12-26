import { expect, test } from "./stubbed";

const run = (id: string, status: string) => ({
  id,
  definition_id: "d1",
  starter_id: "u1",
  name: `Run ${id}`,
  status,
  head_seq: 3,
  started_at: "2026-12-01T09:00:00Z",
  completed_at: null,
  results: status === "completed" ? ["Rejected"] : [],
  active_steps:
    status === "running"
      ? [
          {
            id: "draft",
            name: "Draft",
            deadline_at: "2026-12-02T09:00:00Z",
            waiting_on: [],
          },
          {
            id: "check",
            name: "Check",
            deadline_at: "9999-12-02T09:00:00Z",
            waiting_on: [],
          },
        ]
      : [],
});

for (const path of ["/runs", "/admin/runs"]) {
  test(`${path} shows later pages, and each tab has its own runs`, async ({
    page,
  }) => {
    await page.route("**/api/v1/**", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/api/v1/auth/me")
        return route.fulfill({
          json: {
            id: "u1",
            display_name: "Ops",
            email: null,
            groups: ["Administrators"],
            is_admin: true,
            has_local_password: false,
            locale: null,
          },
        });
      if (url.pathname === "/api/v1/definitions/d1")
        return route.fulfill({ json: { id: "d1", name: "Sign-off" } });
      if (url.pathname !== "/api/v1/runs")
        return route.fulfill({ json: { items: [], next_cursor: null } });
      const current = url.searchParams.getAll("status").includes("running");
      const second = url.searchParams.get("cursor") === "k/2=";
      return route.fulfill({
        json: current
          ? {
              items: [run(second ? "bbbbbbbb" : "aaaaaaaa", "running")],
              next_cursor: second ? null : "k/2=",
            }
          : { items: [run("cccccccc", "completed")], next_cursor: null },
      });
    });
    await page.goto(path);
    const row = (id: string) => page.getByRole("link", { name: id });
    await expect(row("aaaaaaaa")).toBeVisible();
    await expect(row("bbbbbbbb")).toHaveCount(0);
    await expect(page.getByText("Draft (overdue)")).toBeVisible();
    await expect(page.getByText("Check (overdue)")).toHaveCount(0);

    await page.getByRole("button", { name: "Load more" }).click();
    await expect(row("bbbbbbbb")).toBeVisible();
    await expect(row("aaaaaaaa")).toBeVisible();
    await expect(page.getByRole("button", { name: "Load more" })).toHaveCount(
      0,
    );

    await page
      .getByRole("navigation", { name: "Run lists" })
      .getByRole("link")
      .last()
      .click();
    await expect(row("cccccccc")).toBeVisible();
    await expect(page.getByText("Completed: Rejected")).toBeVisible();
    await expect(row("aaaaaaaa")).toHaveCount(0);
  });
}

test("the group filter keeps the runs that wait on one of my groups", async ({
  page,
}) => {
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/v1/auth/me")
      return route.fulfill({
        json: {
          id: "u1",
          display_name: "Mary",
          email: null,
          groups: ["Finance", "R&D"],
          is_admin: false,
          has_local_password: false,
          locale: null,
        },
      });
    if (url.pathname === "/api/v1/definitions/d1")
      return route.fulfill({ json: { id: "d1", name: "Sign-off" } });
    if (url.pathname !== "/api/v1/runs")
      return route.fulfill({ json: { items: [], next_cursor: null } });
    const team = url.searchParams.get("team");
    const items = [run("aaaaaaaa", "running"), run("bbbbbbbb", "running")];
    return route.fulfill({
      json: {
        items: !team ? items : team === "R&D" ? items.slice(1) : [],
        next_cursor: null,
      },
    });
  });
  await page.goto("/runs");
  const filter = page.getByLabel("Waiting on group");
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(rows).toHaveCount(2);

  await filter.focus();
  await filter.selectOption("R&D");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Run bbbbbbbb");
  await expect(filter).toBeFocused();

  // The choice is in the address, so a reload and a shared link keep it.
  await page.reload();
  await expect(rows).toHaveCount(1);
  await expect(filter).toHaveValue("R&D");

  await filter.selectOption("Finance");
  await expect(page.getByText(/waits on Finance/)).toBeVisible();

  await page.getByRole("link", { name: "Completed" }).click();
  await expect(filter).toHaveCount(0);
  await expect(rows).toHaveCount(2);
});
