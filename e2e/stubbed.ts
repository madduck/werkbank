import { test as base } from "@playwright/test";

export {
  expect,
  type Page,
  type Route,
  type WebSocketRoute,
} from "@playwright/test";

/**
 * The test function for specs that stub the engine. It also stubs the update socket, which opens and
 * stays silent. Without that, the message about the lost connection covers part of the page.
 */
export const test = base.extend<{ socket: void }>({
  socket: [
    async ({ page }, use) => {
      await page.routeWebSocket("**/api/v1/updates", () => {});
      await use();
    },
    { auto: true },
  ],
});
