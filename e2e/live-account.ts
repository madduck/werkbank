import type { Page } from "@playwright/test";

/**
 * Shows the interface in the browser's language, whatever language the account stores. The live
 * specs look for English text, and a person may have chosen another language for a dev account.
 * This patches `fetch` in the page. `route.fetch` would print the session cookies when it fails.
 */
export async function ignoreStoredLanguage(page: Page) {
  await page.addInitScript(() => {
    const real = window.fetch;
    window.fetch = async (input, init) => {
      const response = await real(input, init);
      if (!response.ok || !String(input).endsWith("/api/v1/auth/me"))
        return response;
      return Response.json({ ...(await response.json()), locale: null });
    };
  });
}
