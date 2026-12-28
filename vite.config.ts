import { sveltekit } from "@sveltejs/kit/vite";
import adapter from "@sveltejs/adapter-static";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";

// In development the engine is reached through the Vite proxy, so the browser sees one origin.
// This matters: engine cookies are __Host- cookies and return_to must be a same-origin path.
const engine = process.env.PROZESSWERK_URL ?? "http://127.0.0.1:8002";

export default defineConfig({
  // Expose PUBLIC_* variables to the client as import.meta.env.PUBLIC_*.
  envPrefix: "PUBLIC_",
  plugins: [
    tailwindcss(),
    sveltekit({
      // Werkbank is a static single-page app; see docs/deployment.md.
      adapter: adapter({ fallback: "index.html" }),
    }),
  ],
  server: {
    proxy: {
      // ws: the live-update socket (/api/v1/updates) goes through the proxy too.
      "/api": { target: engine, changeOrigin: false, ws: true },
    },
  },
  test: {
    include: ["src/**/*.test.ts", "deploy/**/*.test.ts"],
    environment: "node",
    setupFiles: ["src/lib/i18n/test-setup.ts"],
  },
});
