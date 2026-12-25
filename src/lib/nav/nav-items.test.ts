import { describe, expect, it } from "vitest";
import type { CurrentUser } from "#lib/api/types";
import { isCurrent, navItems } from "./nav-items";

function user(
  groups: string[],
  is_admin = false,
  has_local_password = false,
): CurrentUser {
  return {
    id: "u1",
    display_name: "Test",
    email: null,
    groups,
    is_admin,
    has_local_password,
  };
}

describe("navItems", () => {
  it("offers only the dashboard and runs to an ordinary user", () => {
    expect(navItems(user(["Finance"])).map((i) => i.labelKey)).toEqual([
      "dashboard.title",
      "nav.runs",
    ]);
  });

  it("groups processes and webhooks under Design for designers", () => {
    const design = navItems(user(["Designers"])).find(
      (i) => i.labelKey === "nav.design",
    );
    expect(design?.href).toBeUndefined();
    expect(design?.children?.map((i) => i.href)).toEqual([
      "/definitions",
      "/webhooks",
    ]);
  });

  it("links to the password page only for local accounts", () => {
    const link = (u: CurrentUser) =>
      navItems(u).find((i) => i.labelKey === "nav.password")?.href;
    expect(link(user([], false, true))).toBe("/account/password");
    expect(link(user([], false, false))).toBeUndefined();
  });

  it("adds Admin for administrators, who may also design", () => {
    expect(navItems(user([], true)).map((i) => i.labelKey)).toEqual([
      "dashboard.title",
      "nav.runs",
      "nav.design",
      "nav.admin",
    ]);
  });
});

describe("isCurrent", () => {
  it("matches the dashboard only on the root path", () => {
    expect(isCurrent("/", "/")).toBe(true);
    expect(isCurrent("/", "/runs")).toBe(false);
  });

  it("matches pages inside an item, not a longer name", () => {
    expect(isCurrent("/definitions", "/definitions/new")).toBe(true);
    expect(isCurrent("/runs", "/runs/abc")).toBe(true);
    expect(isCurrent("/runs", "/runsx")).toBe(false);
    expect(isCurrent("/runs", "/admin/runs")).toBe(false);
  });
});
