import { expect, test } from "@playwright/test";

test.skip(!process.env.SMOKE_URL, "set SMOKE_URL to the deployed origin");
const LIVE = process.env.SMOKE_EXPECT_LIVE === "1";

test("deployed origin serves the app and the sample workflow works", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const res = await page.goto("/");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/from information to independence/i);
  await page.getByRole("radio", { name: /^Stored sample/ }).check();
  await page.getByRole("button", { name: /load sample notice/i }).click();
  await page.getByRole("button", { name: "Analyse notice" }).click();
  await expect(page.getByRole("heading", { name: /your checklist/i })).toBeVisible();
  await expect(page.locator("ol.steps > li")).toHaveCount(7);
  await expect(page.getByText("Sample mode (stored example, no AI used)")).toBeVisible();
  expect(errors).toEqual([]);
});

test("live AI option reflects the deployment's real configuration", async ({ page }) => {
  await page.goto("/");
  const live = page.getByRole("radio", { name: /^Live AI/ });
  if (LIVE) await expect(live).toBeEnabled();
  else {
    await expect(live).toBeDisabled();
    await expect(page.getByText(/not available in this deployment/i)).toBeVisible();
  }
});

test("served HTML contains no debug-mode switch or private key", async ({ request }) => {
  const body = await (await request.get("/")).text();
  expect(body).not.toMatch(/FIREBASE_APPCHECK_DEBUG_TOKENs*=s*(true|!0)/);
  expect(body).not.toMatch(/-----BEGIN [A-Z ]*PRIVATE KEY-----/);
});
