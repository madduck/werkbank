import { describe, expect, it } from "vitest";
import type { Directory } from "#lib/api/types";
import {
  addMembers,
  choiceOf,
  choicesFor,
  firstGroupOf,
  kindOf,
  labelOf,
  memberKey,
  memberOf,
  refOf,
} from "./directory";

const DIRECTORY: Directory = {
  people: [
    {
      provider: "local",
      subject: "jane",
      display_name: "Jane",
      is_active: true,
    },
    {
      provider: "oidc:https://example.org",
      subject: "ben-sub",
      display_name: "Ben",
      is_active: true,
    },
  ],
  groups: [{ name: "Finance", members: [] }],
};

describe("choicesFor", () => {
  it("lists people first, then groups, and shows OIDC without the subject or issuer", () => {
    expect(choicesFor(DIRECTORY).map((c) => c.label)).toEqual([
      "Jane (jane)",
      "Ben (OIDC)",
      "Group: Finance",
    ]);
  });
});

describe("choiceOf and refOf", () => {
  const choices = choicesFor(DIRECTORY);

  it("finds the choice a stored local person or group names", () => {
    expect(choiceOf({ person: "jane" }, choices)?.label).toBe("Jane (jane)");
    expect(
      choiceOf({ person: "jane", provider: "local" }, choices)?.label,
    ).toBe("Jane (jane)");
    expect(choiceOf({ group: "Finance" }, choices)?.label).toBe(
      "Group: Finance",
    );
  });

  it("matches a person only on the provider that names them", () => {
    expect(choiceOf({ person: "ben-sub" }, choices)).toBeUndefined();
    expect(
      choiceOf(
        { person: "ben-sub", provider: "oidc:https://example.org" },
        choices,
      )?.label,
    ).toBe("Ben (OIDC)");
  });

  it("finds nothing for a reference the list does not have", () => {
    expect(choiceOf({ group: "Gone" }, choices)).toBeUndefined();
    expect(choiceOf({ group: "" }, choices)).toBeUndefined();
  });

  it("writes the attributes that name each choice, with no provider for local people", () => {
    expect(refOf(choices[0])).toEqual({ person: "jane" });
    expect(refOf(choices[1])).toEqual({
      person: "ben-sub",
      provider: "oidc:https://example.org",
    });
    expect(refOf(choices[2])).toEqual({ group: "Finance" });
  });
});

describe("kindOf", () => {
  it("reads the kind from the shape, so an empty people list is a people list", () => {
    expect(kindOf({ person: "jane", members: [] })).toBe("person");
    expect(kindOf({ group: "Finance", members: [] })).toBe("group");
    expect(kindOf({ members: [] })).toBe("people");
    expect(kindOf({ members: [{ person: "jane" }] })).toBe("people");
  });
});

describe("people list members", () => {
  const jane = { person: "jane" };
  const ben = { person: "ben-sub", provider: "oidc:https://example.org" };

  it("writes a local person without a provider and an OIDC person with one", () => {
    expect(memberOf(DIRECTORY.people[0])).toEqual(jane);
    expect(memberOf(DIRECTORY.people[1])).toEqual(ben);
  });

  it("names a local member the same with or without its provider", () => {
    expect(memberKey({ person: "jane", provider: "local" })).toBe(
      memberKey(jane),
    );
    expect(memberKey(ben)).not.toBe(memberKey({ person: "ben-sub" }));
  });

  it("adds members in order and skips those already listed", () => {
    const members = addMembers([jane], [ben, jane, { person: "jane" }]);
    expect(members).toEqual([jane, ben]);
  });

  it("does not change the list it is given", () => {
    const members = [jane];
    addMembers(members, [ben]);
    expect(members).toEqual([jane]);
  });
});

describe("firstGroupOf", () => {
  const [jane, ben] = choicesFor(DIRECTORY);
  const finance = { name: "Finance", members: DIRECTORY.people };
  const sales = { name: "Sales", members: [DIRECTORY.people[0]] };

  it("names the first group in directory order that has the person", () => {
    expect(firstGroupOf(jane, [finance, sales])).toBe("Finance");
    expect(firstGroupOf(jane, [sales, finance])).toBe("Sales");
  });

  it("names no group for a person in none", () => {
    expect(firstGroupOf(jane, [])).toBeUndefined();
    expect(firstGroupOf(ben, [sales])).toBeUndefined();
  });

  it("matches an OIDC person by provider and subject, not by name", () => {
    expect(firstGroupOf(ben, [sales, finance])).toBe("Finance");
  });
});

describe("labelOf", () => {
  const people = choicesFor(DIRECTORY).filter((c) => c.kind === "person");

  it("labels a member by its person", () => {
    expect(labelOf({ person: "jane" }, people)).toBe("Jane (jane)");
  });

  it("labels a member that names no person, and keeps its key so it can be removed", () => {
    const malformed = { provider: "oidc:https://example.org" };
    expect(labelOf(malformed, people)).toBe("Unnamed person");
    expect(memberKey(malformed)).toBe('["oidc:https://example.org",null]');
  });
});
