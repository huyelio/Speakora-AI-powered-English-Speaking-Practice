import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests against a running app (`npm run dev`) and a real Supabase project: npm run test:e2e
 * Files are named *.e2e.ts so Vitest's default *.test / *.spec glob never picks them up.
 */
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    viewport: { width: 1366, height: 900 },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } } }],
});
