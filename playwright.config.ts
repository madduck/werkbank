import { createHash } from "node:crypto";
import { defineConfig } from "@playwright/test";

/**
 * Each worktree gets its own port, so that two sessions never test each other's code. The main
 * checkout keeps 5173. Set E2E_PORT if the engine must accept the origin, for the live socket.
 */
function testPort(): number {
  if (process.env.E2E_PORT) return Number(process.env.E2E_PORT);
  if (!import.meta.dirname.includes("/.worktrees/")) return 5173;
  const hash = createHash("sha256")
    .update(import.meta.dirname)
    .digest();
  return 5200 + (hash.readUInt16BE() % 2000);
}
const port = testPort();

// Browser tests run against the Vite dev server, or in CI against the build. Most specs stub /api/v1 with page.route; the
// *-live spec calls the engine on 127.0.0.1:8002 (see README).
// Set CHROMIUM_PATH to reuse an installed Chromium instead of Playwright's download.
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  use: {
    baseURL: `http://localhost:${port}`,
    // The sandbox binary in the sandbox image is not setuid root, so Chromium needs --no-sandbox.
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: process.env.CHROMIUM_PATH ? ["--no-sandbox"] : [],
    },
  },
  webServer: {
    command: `npm run ${process.env.CI ? "preview" : "dev"} -- --host localhost --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    // A server that is there already may serve another checkout.
    reuseExistingServer: false,
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
