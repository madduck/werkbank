import {
  getPreferences,
  saveLocale,
  savePreferences,
} from "#lib/api/endpoints";
import type { CurrentUser, StoredPreferences } from "#lib/api/types";
import {
  i18n,
  LOCALE_KEY,
  supportedLocale,
  t,
  type Locale,
} from "#lib/i18n/i18n.svelte";
import {
  theme,
  THEME_KEY,
  THEMES,
  type ThemeId,
} from "#lib/theme/theme.svelte";
import { startableNav } from "#lib/nav/startable-nav.svelte";
import {
  showToast,
  TOAST_CHOICES,
  TOAST_KEY,
  toastSettings,
} from "#lib/toast.svelte";

/** The user whose settings this browser caches. Absent for choices made while signed out. */
const OWNER_KEY = "werkbank-settings-user";

let signedIn = false;

/**
 * Applies the user's settings from the engine. They win over the cached ones, which exist so that
 * the page starts in the right theme and language. Choices made here before anyone signed in are
 * stored for this user where they have none yet. Another user's cached choices are dropped.
 */
export async function loadSettings(me: CurrentUser): Promise<void> {
  signedIn = true;
  try {
    const stored = await getPreferences();
    const unowned = localStorage.getItem(OWNER_KEY) === null;

    if (me.locale !== null) i18n.set(supportedLocale(me.locale));
    else if (unowned && i18n.override) await saveLocale(i18n.override);
    else i18n.set(null);

    const adopted: StoredPreferences = {};
    if (stored.theme !== undefined || !unowned)
      theme.set(THEMES.find((x) => x.id === stored.theme)?.id ?? null);
    else if (localStorage.getItem(THEME_KEY) !== null)
      adopted.theme = theme.current;
    if (stored.toastSeconds !== undefined || !unowned)
      toastSettings.set(
        TOAST_CHOICES.find((x) => x === stored.toastSeconds) ?? null,
      );
    else if (localStorage.getItem(TOAST_KEY) !== null)
      adopted.toastSeconds = toastSettings.seconds;
    startableNav.show = stored.startableNav === true;
    if (Object.keys(adopted).length) await savePreferences(adopted);

    localStorage.setItem(OWNER_KEY, me.id);
  } catch {
    // The cached settings stay in use, and the next load tries again.
  }
}

/** Removes the cached settings, so the next user of this browser does not see them. */
export function forgetSettings() {
  signedIn = false;
  for (const key of [OWNER_KEY, LOCALE_KEY, THEME_KEY, TOAST_KEY])
    localStorage.removeItem(key);
}

export function chooseLocale(locale: Locale | null) {
  i18n.set(locale);
  return store(() => saveLocale(locale));
}

export function chooseTheme(id: ThemeId) {
  theme.set(id);
  return store(() => savePreferences({ theme: id }));
}

export function chooseToastSeconds(seconds: number) {
  toastSettings.set(seconds);
  return store(() => savePreferences({ toastSeconds: seconds }));
}

export function chooseStartableNav(show: boolean) {
  startableNav.show = show;
  return store(() => savePreferences({ startableNav: show }));
}

/** Saves a choice to the engine. On the sign-in page there is no account to save it to. */
async function store(save: () => Promise<unknown>): Promise<void> {
  if (!signedIn) return;
  try {
    await save();
  } catch {
    showToast(t("settings.saveFailed"), "error");
  }
}
