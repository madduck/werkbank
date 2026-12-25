import { describe, expect, it } from "vitest";
import type { CurrentUser, DefinitionView } from "#lib/api/types";
import { canEditDefinitions, latestVersions } from "./definitions";

describe("canEditDefinitions", () => {
  it.each([
    [true, [], true],
    [false, ["Designers"], true],
    [false, ["Finance"], false],
  ])("admin %s with groups %j: %s", (is_admin, groups, allowed) => {
    const user: CurrentUser = {
      id: "u",
      display_name: "U",
      email: null,
      groups,
      is_admin,
      has_local_password: false,
      locale: null,
    };
    expect(canEditDefinitions(user)).toBe(allowed);
  });
});

it("keeps the newest version of each process, in the engine's order", () => {
  const rows = [
    { name: "B", version: 1 },
    { name: "A", version: 3 },
    { name: "A", version: 2 },
  ] as DefinitionView[];
  expect(latestVersions(rows)).toEqual([rows[0], rows[1]]);
});
