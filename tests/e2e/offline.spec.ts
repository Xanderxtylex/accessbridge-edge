/**
 * Offline-first (Part 3): app shell from the service worker cache, offline basic mode on an image (local OCR ->
 * deterministic facts -> read aloud), and the offline queue with re-consent. Production build (next start).
 * Cloud endpoints are blocked and counted; none may be called.
 */
import path from "node:path";
import { type Page, expect, test } from "@playwright/test";

const FLYER = path.resolve(__dirname, "../../public/samples/lagoon-city-registration-flyer.png");

async function countCloud(page: Page) {
  const hits: string[] = [];
  await page.route(/generativelanguage\.googleapis\.com|firebasevertexai\.googleapis\.com/, (route) => {
    hits.push(route.request().url());
    return route.abort();
  });
  return hits;
}

async function noDeviceModel(page: Page) {
  await page.addInitScript(() => Object.defineProperty(window, "LanguageModel", { value: undefined, configurable: true, writable: true }));
}

/** First visit online until the service worker controls the page and has cached the shell and engines. */
async function primeOffline(page: Page) {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.waitForLoadState("networkidle");
}

test("the app opens with no connection after the first visit", async ({ page, context }) => {
  await primeOffline(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Offline status" })).toContainText("You're offline.");
});

test("offline basic mode on an image: local OCR -> key facts by code -> read aloud, nothing sent", async ({ page, context }) => {
  test.setTimeout(120_000);
  await noDeviceModel(page);
  const cloud = await countCloud(page);
  await primeOffline(page);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("tab", { name: "Image" }).click();
  await page.locator('input[type=file][accept="image/png,image/jpeg,image/webp"]').setInputFiles(FLYER);
  const origin = page.getByRole("region", { name: "Where this text came from" });
  await expect(origin).toContainText("on this device by local text recognition", { timeout: 90_000 });
  await expect(page.getByRole("tab", { name: "Text" })).toHaveAttribute("aria-selected", "true");
  const text = await page.getByLabel("Notice text", { exact: true }).inputValue();
  expect(text).toMatch(/acceptance fee/i);
  expect(text).toMatch(/24\/01\/2027/);
  await page.getByRole("button", { name: "Analyse notice" }).click();
  await expect(page.getByRole("heading", { name: "Basic mode: text read and key facts found by code, no AI steps." })).toBeVisible();
  await expect(page.getByText("24 January 2027", { exact: false }).first()).toBeVisible();
  await page.getByRole("button", { name: "Read the key facts aloud" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Reading aloud|No speech voice/ })).toBeVisible();
  expect(cloud).toHaveLength(0);
});

test("offline voice note is saved locally and only sent after asking again", async ({ page, context }) => {
  const cloud = await countCloud(page);
  await page.goto("/");
  const live = page.getByRole("radio", { name: /^Live AI/ });
  test.skip(await live.isDisabled(), "Live AI is not configured in this build");
  await live.check();
  await context.setOffline(true);
  await page.getByRole("tab", { name: "Voice" }).click();
  await page.locator('input[type=file][accept="audio/*"]').setInputFiles({ name: "announcement.webm", mimeType: "audio/webm", buffer: Buffer.from("synthetic") });
  const ask = page.getByRole("region", { name: "Save the voice note for later?" });
  await expect(ask).toBeFocused();
  await ask.getByRole("button", { name: "Save on this device" }).click();
  const saved = page.getByRole("region", { name: "Saved on this device" }).or(page.locator("section", { has: page.getByRole("heading", { name: "Saved on this device" }) }));
  await expect(saved).toContainText("Waiting for connection.");
  await context.setOffline(false);
  await expect(saved).toContainText("Ready to send.");
  await expect(saved.getByRole("button", { name: "Send “announcement.webm” to Google's cloud now" })).toBeVisible();
  await page.waitForTimeout(1500);
  expect(cloud).toHaveLength(0); // never auto-sent
  await saved.getByRole("button", { name: "Delete everything saved" }).click();
  await expect(page.getByRole("heading", { name: "Saved on this device" })).toBeHidden();
});
