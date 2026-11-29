/**
 * Product screenshots for the submission (Phase 3): SCREENSHOTS=1 npx playwright test tests/e2e/screenshots.spec.ts --project=desktop
 * Writes artifacts/screenshots/<state>-<width>.png at 1440 and 390 px. Skipped in the normal gate.
 * Uses the labelled sample mode and the synthetic flyer only; no live AI and no cloud.
 */
import path from "node:path";
import { type Page, expect, test } from "@playwright/test";

test.skip(!process.env.SCREENSHOTS, "set SCREENSHOTS=1 to capture product screenshots");

const OUT = path.resolve(__dirname, "../../artifacts/screenshots");
const shot = (page: Page, name: string, width: number) => page.screenshot({ path: path.join(OUT, `${name}-${width}.png`), fullPage: true });

for (const width of [1440, 390]) {
  test(`screenshots at ${width}px`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.addInitScript(() => Object.defineProperty(window, "LanguageModel", { value: undefined, configurable: true, writable: true }));
    await page.route(/generativelanguage\.googleapis\.com|firebasevertexai\.googleapis\.com/, (r) => r.abort());
    await page.setViewportSize({ width, height: width > 800 ? 900 : 844 });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await shot(page, "01-landing", width);

    // Labelled sample mode: the checklist with evidence.
    await page.locator("#src-sample").check();
    await page.getByRole("button", { name: "Load sample notice into the box" }).click();
    await page.getByRole("button", { name: "Analyse notice" }).click();
    await expect(page.getByRole("heading", { name: /your checklist/i })).toBeVisible({ timeout: 30_000 });
    await shot(page, "02-checklist-sample", width);

    // The flyer read on this device, then Basic mode (facts found by code).
    await page.reload();
    await page.getByRole("button", { name: "Try a sample WhatsApp flyer" }).click();
    await expect(page.getByRole("region", { name: "Where this text came from" })).toBeVisible({ timeout: 90_000 });
    await shot(page, "03-flyer-read-on-device", width);
    await page.getByRole("button", { name: "Basic mode (no AI)" }).click();
    await expect(page.getByRole("heading", { name: "Basic mode: text read and key facts found by code, no AI steps." })).toBeVisible();
    await shot(page, "04-basic-mode", width);
  });
}
