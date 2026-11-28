import { defineConfig } from "@playwright/test";

/**
 * LIVE suites, run by hand or after each production deploy. They use installed Chrome on the dedicated test
 * profile (scripts/ondevice/profile.mjs), one worker, headed (the built-in model needs a real browser window).
 *   npm run smoke:prod      -> tests/live/prod.spec.ts      (alias)
 *   npm run smoke:ondevice  -> tests/live/ondevice.spec.ts  (alias + local dev server for /dev/eval)
 */
export default defineConfig({
  testDir: "tests/live",
  timeout: 15 * 60_000,
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: { trace: "off", video: "off", screenshot: "off" },
});
