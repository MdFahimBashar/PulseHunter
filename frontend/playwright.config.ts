import { defineConfig } from "@playwright/test";
export default defineConfig({
  globalSetup: "./tests/setup.ts",
  testDir: "tests",
  workers: 1,
  timeout: 45000,
  retries: 0,
  expect: { timeout: 9000 },
  use: {
    actionTimeout: 8000,
    channel: process.env.PH_BROWSER,
    viewport: { width: 1366, height: 768 },
    reducedMotion: "reduce",
    screenshot: "only-on-failure",
  },
});
