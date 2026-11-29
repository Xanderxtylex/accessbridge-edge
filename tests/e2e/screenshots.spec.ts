/**
 * Product screenshots for the submission gallery:
 *   SCREENSHOTS=1 npx playwright test tests/e2e/screenshots.spec.ts --project=desktop
 * Writes artifacts/screenshots/<n>-<screen>-<width>.png at 1440 and 390 px. Skipped in the normal gate.
 * Gallery images must be honest: the checklist shown is the labelled sample ("Sample, not a live AI answer"), never a
 * test double dressed up as a live AI result. The flyer is synthetic and is read by real local OCR.
 */
import { rmSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { type Page, expect, test } from "@playwright/test";

test.skip(!process.env.SCREENSHOTS, "set SCREENSHOTS=1 to capture product screenshots");

const OUT = path.resolve(__dirname, "../../artifacts/screenshots");
const shot = (page: Page, name: string, width: number) => page.screenshot({ path: path.join(OUT, `${name}-${width}.png`), fullPage: true });

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
  for (const f of readdirSync(OUT)) if (f.endsWith(".png")) rmSync(path.join(OUT, f));
});

for (const width of [1440, 390]) {
  test(`screenshots at ${width}px`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height: width > 800 ? 900 : 844 });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await shot(page, "01-landing", width);

    await page.goto("/app");
    await page.waitForLoadState("networkidle");
    await shot(page, "02-workspace", width);

    await page.goto("/app?sample=clean");
    await expect(page.getByLabel("Notice text", { exact: true })).toHaveValue(/RIVERBEND/);
    await page.getByRole("button", { name: "Make my checklist" }).click();
    await expect(page.getByRole("button", { name: "Read all aloud" })).toBeVisible({ timeout: 60_000 });
    await page.locator("ol.steps > li").first().getByRole("button", { name: "Show where it says this" }).click();
    await shot(page, "03-checklist-sample", width);

    await page.goto("/app?sample=flyer");
    await expect(page.getByRole("region", { name: "Where this text came from" })).toBeVisible({ timeout: 90_000 });
    await page.getByRole("button", { name: "Read without AI" }).click();
    await expect(page.getByRole("heading", { name: "Basic reading" })).toBeVisible();
    await shot(page, "04-basic-reading-flyer", width);
  });
}
