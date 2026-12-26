import { defineConfig, devices } from "@playwright/test";

const port = Number.parseInt(process.env.OFFLINE_CHESS_TEST_PORT ?? "4189", 10) || 4189;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  // Real Suite caches and persisted-profile copies are storage-heavy. Bound
  // browser concurrency; multi-tab/worker coordination is tested within cases.
  workers: 2,
  retries: process.env.CI ? 2 : 0,
  reporter: "line",
  use: {
    baseURL,
    trace: "on-first-retry",
    channel: process.env.OFFLINE_CHESS_BROWSER_CHANNEL || undefined,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"] },
    },
  ],
  webServer: {
    command: "npm run build && npm run preview",
    env: { OFFLINE_CHESS_PORT: String(port), OFFLINE_CHESS_TEST_FIXTURES: "1" },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
