import { defineConfig } from '@playwright/test';

// Browser tests run against the Vite dev server. The engine is never contacted: each spec
// stubs /api/v1 with page.route. Set CHROMIUM_PATH to reuse an installed Chromium instead of
// Playwright's own download.
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  use: {
    baseURL: 'http://localhost:5173',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined }
  },
  webServer: {
    command: 'npm run dev -- --host localhost --port 5173 --strictPort',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }]
});
