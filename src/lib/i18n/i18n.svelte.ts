import { de } from "./de";
import { en, type MessageKey } from "./en";

/** Every supported language. To add one: add its PO file and its generation in scripts/i18n.mjs, then add it here and to LOCALE_NAMES. */
const CATALOGS = { en, de } satisfies Record<
  string,
  Record<MessageKey, string>
>;
export type Locale = keyof typeof CATALOGS;
export const LOCALES = Object.keys(CATALOGS) as Locale[];

/** Each language named in itself, so a reader can find theirs whatever the current language is. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  de: "Deutsch",
};

export const LOCALE_KEY = "werkbank-locale";

/** The supported language of a tag, by primary subtag, or null. */
export function supportedLocale(tag: string): Locale | null {
  const primary = tag.toLowerCase().split("-")[0];
  return (LOCALES as string[]).includes(primary) ? (primary as Locale) : null;
}

/**
 * The first language in the browser's list that the UI supports, matched on its primary subtag
 * (de-CH counts as de). English when none matches.
 */
export function matchLocale(languages: readonly string[]): Locale {
  for (const tag of languages) {
    const locale = supportedLocale(tag);
    if (locale) return locale;
  }
  return "en";
}

class I18nState {
  /** The language the user chose, or null to follow the browser. */
  override = $state<Locale | null>(null);
  readonly browser: Locale;

  constructor() {
    this.browser = matchLocale(
      typeof navigator !== "undefined" ? navigator.languages : [],
    );
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(LOCALE_KEY);
      if (saved && (LOCALES as string[]).includes(saved))
        this.override = saved as Locale;
    }
  }

  /** The language in use. */
  get current(): Locale {
    return this.override ?? this.browser;
  }

  /** Chooses a language, or null to follow the browser again. Cached in this browser; see synced-settings.ts. */
  set(locale: Locale | null) {
    this.override = locale;
    if (typeof localStorage === "undefined") return;
    if (locale) localStorage.setItem(LOCALE_KEY, locale);
    else localStorage.removeItem(LOCALE_KEY);
  }
}

export const i18n = new I18nState();

/**
 * The text for a key in the current language. Placeholders {name} are filled from params.
 * Reading i18n.current inside a template or $derived makes it update when the language changes.
 * shortcut: no plural rules, so a count gets its own key when the two forms differ; add
 * Intl.PluralRules when a language needs more forms.
 */
export function t(
  key: MessageKey,
  params: Record<string, string | number> = {},
): string {
  const template: string = CATALOGS[i18n.current][key];
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
