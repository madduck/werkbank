import { describe, expect, it } from "vitest";
import type { Directory } from "#lib/api/types";
import { choiceOf, choicesFor, refOf } from "./directory";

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
  groups: [{ name: "Finance" }],
};

describe("choicesFor", () => {
  it("lists people first, then groups, and shows OIDC without the subject or issuer", () => {
    expect(choicesFor(DIRECTORY).map((c) => c.label)).toEqual([
      "Jane (jane)",
      "Ben (OIDC)",
      "Group: Finance",
    ]);
  });

  it("numbers labels that would otherwise repeat", () => {
    const twice: Directory = {
      people: [
        {
          provider: "oidc:https://example.org",
          subject: "a",
          display_name: "Ben",
          is_active: true,
        },
        {
          provider: "oidc:https://example.org",
          subject: "b",
          display_name: "Ben",
          is_active: true,
        },
      ],
      groups: [],
    };
    expect(choicesFor(twice).map((c) => [c.label, c.ref])).toEqual([
      ["Ben (OIDC)", "a"],
      ["Ben (OIDC) 2", "b"],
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
