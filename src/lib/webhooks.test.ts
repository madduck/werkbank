import { describe, expect, it } from "vitest";
import { ApiError } from "#lib/api/client";
import type { WebhookView } from "#lib/api/types";
import {
  blankValue,
  changeOf,
  draftOf,
  isMoved,
  keepsStored,
  usableBy,
  webhookProblem,
} from "./webhooks";

const VIEW: WebhookView = {
  name: "finance",
  description: "Ledger",
  url: "https://example.org/hook",
  process: null,
  bearer: { value: null },
  headers: [
    { name: "x-key", value: null, secret: true },
    { name: "x-team", value: "books", secret: false },
  ],
  query: [],
  used_by: ["Draft"],
};

describe("draftOf and changeOf", () => {
  it("send back an unchanged webhook without touching its secrets", () => {
    const { name: _name, used_by: _used, ...settings } = VIEW;
    expect(changeOf(draftOf(VIEW))).toEqual(settings);
  });

  it("send new secrets, and clear what was removed", () => {
    const draft = draftOf(VIEW);
    draft.headers[0].value = "new";
    draft.bearer = null;
    draft.process = "Draft";
    expect(changeOf(draft)).toMatchObject({
      bearer: null,
      process: "Draft",
      headers: [
        { name: "x-key", value: "new", secret: true },
        { name: "x-team", value: "books", secret: false },
      ],
    });
  });

  it("start empty, with the name a process asked for", () => {
    expect(draftOf(null, "finance")).toMatchObject({
      name: "finance",
      url: "",
      bearer: null,
      headers: [],
    });
  });
});

describe("keepsStored", () => {
  it("is true only for a stored secret under its own name on the same host", () => {
    const [key, team] = draftOf(VIEW).headers;
    expect(keepsStored(key, false)).toBe(true);
    expect(keepsStored(key, true)).toBe(false);
    expect(keepsStored({ ...key, name: "x-other" }, false)).toBe(false);
    expect(keepsStored(team, false)).toBe(false);
    expect(keepsStored(blankValue(true), false)).toBe(false);
    expect(keepsStored(draftOf(VIEW).bearer!, false)).toBe(true);
  });
});

describe("isMoved", () => {
  it("compares the host and port only", () => {
    const before = "https://example.org/hook";
    expect(isMoved(before, "https://example.org:443/other?x=1")).toBe(false);
    expect(isMoved(before, "https://example.org:8443/hook")).toBe(true);
    expect(isMoved(before, "https://example.net/hook")).toBe(true);
    expect(isMoved(before, "not an address")).toBe(true);
  });
});

describe("usableBy", () => {
  it("respects a restriction to one process", () => {
    expect(usableBy(VIEW, "Draft")).toBe(true);
    expect(usableBy({ ...VIEW, process: "Draft" }, "Draft")).toBe(true);
    expect(usableBy({ ...VIEW, process: "Other" }, "Draft")).toBe(false);
  });
});

describe("webhookProblem", () => {
  const refused = (
    status: number,
    problem: string | null,
    fields: Record<string, string> | null = null,
  ) => webhookProblem(new ApiError(status, problem, fields, "Refused"));

  it("says what to do", () => {
    expect(refused(409, "webhook_exists")).toContain("another name");
    expect(refused(422, "invalid_request", { url: "value_error" })).toContain(
      "https://",
    );
    expect(refused(403, null)).toContain("administrators");
    expect(refused(404, null)).toContain("no longer exists");
    expect(webhookProblem(new TypeError("offline"))).toContain("Try again");
  });
});
