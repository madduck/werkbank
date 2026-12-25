import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { buildCatalogues } from "../../../scripts/po.mjs";
import { de } from "./de";
import { en, type MessageKey } from "./en";
import { i18n, matchLocale, t } from "./i18n.svelte";

const read = (url: URL) => readFileSync(url, "utf8");
const poDir = new URL("../../../locales/", import.meta.url);
const template = read(new URL("werkbank.pot", poDir));
const german = read(new URL("de.po", poDir));

describe("matchLocale", () => {
  it("takes the first browser language the UI supports, by primary subtag", () => {
    expect(matchLocale(["fr-FR", "de-CH", "en"])).toBe("de");
    expect(matchLocale(["de"])).toBe("de");
  });

  it("falls back to English when no listed language is supported", () => {
    expect(matchLocale(["fr-FR"])).toBe("en");
    expect(matchLocale([])).toBe("en");
  });
});

describe("t", () => {
  afterEach(() => i18n.set(null));

  it("fills placeholders from the parameters", () => {
    i18n.set("en");
    expect(t("nav.liveUpdates", { state: "Connected" })).toBe(
      "Live updates: Connected",
    );
  });

  it("follows the override, and returns to the browser language when cleared", () => {
    i18n.set("de");
    expect(t("nav.signOut")).toBe("Abmelden");
    i18n.set(null);
    expect(i18n.current).toBe(i18n.browser);
  });
});

describe("generated catalogues", () => {
  it("match the PO files; run npm run i18n after an edit", () => {
    expect({
      en: read(new URL("en.ts", import.meta.url)),
      de: read(new URL("de.ts", import.meta.url)),
    }).toEqual(buildCatalogues(template, german));
  });

  it("refuse a fuzzy translation", () => {
    const fuzzy = german.replace(
      'msgctxt "common.cancel"',
      '#, fuzzy\nmsgctxt "common.cancel"',
    );
    expect(() => buildCatalogues(template, fuzzy)).toThrow(
      "fuzzy, check and remove the flag: common.cancel",
    );
  });

  it("refuse a translation whose English text is out of date", () => {
    const stale = german.replace('msgid "Cancel"', 'msgid "Stop"');
    expect(() => buildCatalogues(template, stale)).toThrow(
      "English text changed, run msgmerge: common.cancel",
    );
  });
});

describe("German catalogue", () => {
  const keys = Object.keys(en) as MessageKey[];
  const placeholders = (text: string) => text.match(/\{\w+\}/g)?.sort() ?? [];

  it("has a non-empty text for every key", () => {
    for (const key of keys) expect(de[key], key).not.toBe("");
  });

  it("keeps the placeholders of each English text", () => {
    for (const key of keys)
      expect(placeholders(de[key]), key).toEqual(placeholders(en[key]));
  });
});
