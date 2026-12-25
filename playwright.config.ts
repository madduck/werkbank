import { defineConfig } from "@playwright/test";

// Browser tests run against the Vite dev server, or in CI against the build. Most specs stub /api/v1 with page.route; the
// *-live spec calls the engine on 127.0.0.1:8002 (see README).
// Set CHROMIUM_PATH to reuse an installed Chromium instead of Playwright's download.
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
    command: `npm run ${process.env.CI ? "preview" : "dev"} -- --host localhost --port 5173 --strictPort`,
    url: "http://localhost:5173",
    reuseExistingServer: !process.env.CI,
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
