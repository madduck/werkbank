import { defineConfig } from "@playwright/test";

// Browser tests run against the Vite dev server. Most specs stub /api/v1 with page.route; the
// *-live spec calls the engine on 127.0.0.1:8002 (see README). PUBLIC_AUTH_LOCAL shows the local
// sign-in form. Set CHROMIUM_PATH to reuse an installed Chromium instead of Playwright's download.
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  use: {
    baseURL: "http://localhost:5173",
    // The sandbox binary in the sandbox image is not setuid root, so Chromium needs --no-sandbox.
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: process.env.CHROMIUM_PATH ? ["--no-sandbox"] : [],
    },
  },
  webServer: {
    command:
      "PUBLIC_AUTH_LOCAL=true npm run dev -- --host localhost --port 5173 --strictPort",
    url: "http://localhost:5173",
    reuseExistingServer: !process.env.CI,
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
