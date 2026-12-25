import { expect, test, type Page, type Route } from "@playwright/test";

// The admin users page with the engine stubbed. Membership changes are slow, so the
// dropdown has to survive the server round trip.
const ADMIN = {
  id: "a1",
  display_name: "Admin",
  email: null,
  groups: ["Administrators"],
  is_admin: true,
};

type Membership = { group_id: string; name: string; source: "local" | "oidc" };

async function stubEngine(page: Page) {
  const groups = [
    { id: "g1", name: "Administrators", members: [] as unknown[] },
    { id: "g2", name: "Auditors", members: [] as unknown[] },
    { id: "g3", name: "Editors", members: [] as unknown[] },
  ];
  const ada: {
    id: string;
    display_name: string;
    is_active: boolean;
    local_login: boolean;
    groups: Membership[];
  } = {
    id: "u1",
    display_name: "Ada",
    is_active: true,
    local_login: true,
    groups: [],
  };
  const users = [ada];
  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    if (pathname === "/api/v1/auth/me") return json(ADMIN);
    if (pathname === "/api/v1/users") {
      return json({
        items: users.map((u) => ({ ...u, groups: [...u.groups] })),
        next_cursor: null,
      });
    }
    if (pathname === "/api/v1/groups")
      return json({ items: groups, next_cursor: null });
    const member = pathname.match(/^\/api\/v1\/users\/u1\/local-groups\/(.+)$/);
    if (member) {
      const name = decodeURIComponent(member[1]);
      const add = request.method() === "PUT";
      await new Promise((resolve) => setTimeout(resolve, 600));
      ada.groups = add
        ? [...ada.groups, { group_id: name, name, source: "local" }]
        : ada.groups.filter((m) => m.name !== name);
      return json({ changed: true });
    }
    return route.fulfill({
      status: 404,
      contentType: "application/problem+json",
      body: '{"type":"about:blank"}',
    });
  });
}

test("the group dropdown stays open and focused while a change is saved", async ({
  page,
}) => {
  await stubEngine(page);
  await page.goto("/admin/users");
  const input = page.getByRole("combobox", { name: "Groups of Ada" });
  await input.click();
  const listbox = page.getByRole("listbox");
  await expect(listbox).toBeVisible();

  await page.getByRole("option", { name: "Auditors", exact: true }).click();

  // The save takes 600 ms. The list must stay open, keep focus and not redraw in between.
  await page.waitForTimeout(1000);
  await expect(listbox).toBeVisible();
  await expect(input).toBeFocused();
  await expect(
    page.getByRole("option", { name: "Administrators", exact: true }),
  ).toBeVisible();
});

test("a failed save is undone in the picker", async ({ page }) => {
  await stubEngine(page);
  await page.route("**/api/v1/users/u1/local-groups/**", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/problem+json",
      body: '{"type":"about:blank"}',
    }),
  );
  await page.goto("/admin/users");
  await page.getByRole("combobox", { name: "Groups of Ada" }).click();
  await page.getByRole("option", { name: "Auditors", exact: true }).click();

  await expect(
    page.locator("ul.selected li", { hasText: "Auditors" }),
  ).toHaveCount(0);
});
