import { afterEach, describe, expect, it } from "vitest";
import { de } from "./de";
import { en, type MessageKey } from "./en";
import { i18n, matchLocale, t } from "./i18n.svelte";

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
