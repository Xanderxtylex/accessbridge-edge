import { defineConfig, devices } from "@playwright/test";

// Deployed-URL smoke test. Usage: SMOKE_URL=https://... npm run test:smoke
export default defineConfig({
  testDir: "tests/smoke",
  timeout: 60_000,
  retries: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.SMOKE_URL, ...devices["Desktop Chrome"] },
});
