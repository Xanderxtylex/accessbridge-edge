/**
 * Offline-first (Part 3): app shell from the service worker cache, offline basic mode on an image (local OCR ->
 * deterministic facts -> read aloud), and the offline queue with re-consent. Production build (next start).
 * Cloud endpoints are blocked and counted; none may be called.
 */
import { writeFileSync } from "node:fs";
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
  await expect(page.locator("html[data-analysis-cached='1']")).toBeAttached({ timeout: 15_000 }); // analysis code fetched for offline use
}

/** Requests for the OCR / PDF engines (the manifest.json size file excepted). */
function watchEngines(page: Page) {
  const seen: { url: string; bytes: number }[] = [];
  page.on("requestfinished", async (req) => {
    const u = new URL(req.url());
    if (!/^\/(ocr|pdfjs)\//.test(u.pathname) || u.pathname === "/ocr/manifest.json") return;
    const body = await (await req.response())?.body().catch(() => null);
    seen.push({ url: u.pathname, bytes: body?.length ?? 0 });
  });
  return seen;
}

/** Explicit "Download offline reading" on the Image tab; returns the engine bytes transferred. */
async function downloadOfflineReading(page: Page) {
  const seen = watchEngines(page);
  await page.getByRole("tab", { name: "Image" }).click();
  const btn = page.getByRole("button", { name: /^Download offline reading \([\d.]+ MB\)$/ });
  await expect(btn).toBeVisible();
  const label = (await btn.textContent()) ?? "";
  await btn.click();
  await expect(page.getByText("Offline reading is ready")).toBeVisible({ timeout: 90_000 });
  await page.waitForLoadState("networkidle");
  return { label, files: seen, bytes: seen.reduce((a, b) => a + b.bytes, 0) };
}

test("OCR and PDF engines are not fetched until the user asks", async ({ page }) => {
  const seen = watchEngines(page);
  await primeOffline(page);
  await page.getByRole("tab", { name: "Image" }).click();
  await page.waitForLoadState("networkidle");
  expect(seen, "no /ocr or /pdfjs file before an image is picked or the download is requested").toEqual([]);
  const d = await downloadOfflineReading(page);
  expect(d.files.some((f) => f.url === "/ocr/lang/eng.traineddata.gz")).toBe(true);
  expect(d.files.filter((f) => f.url.startsWith("/ocr/core/"))).toHaveLength(1);
  writeFileSync(
    path.resolve(__dirname, "../../docs/submission/evidence/offline-reading-download.json"),
    JSON.stringify({ measuredAt: new Date().toISOString(), browser: test.info().project.name, buttonLabel: d.label, engineBytes: d.bytes, files: d.files }, null, 2) + "\n",
  );
});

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
  await downloadOfflineReading(page);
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

test("low-end mobile (360x640, 4x CPU throttle): offline basic mode on an image works; time recorded", async ({ page, context }, info) => {
  test.skip(info.project.name !== "desktop", "one throttled run is enough; it sets its own viewport");
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 360, height: 640 });
  await noDeviceModel(page);
  const cloud = await countCloud(page);
  await primeOffline(page);
  await downloadOfflineReading(page);
  await context.setOffline(true);
  // CDP session opened only after going offline (opened earlier, the page kept reporting navigator.onLine = true).
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  // Offline on this session too: with a second CDP session attached, Playwright's offline emulation alone left
  // navigator.onLine = true in this test.
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  const t0 = Date.now();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const shellMs = Date.now() - t0;
  await page.getByRole("tab", { name: "Image" }).click();
  const t1 = Date.now();
  await page.locator('input[type=file][accept="image/png,image/jpeg,image/webp"]').setInputFiles(FLYER);
  await expect(page.getByRole("region", { name: "Where this text came from" })).toContainText("on this device by local text recognition", { timeout: 200_000 });
  const ocrMs = Date.now() - t1;
  await page.getByRole("button", { name: "Analyse notice" }).click();
  await expect(page.getByRole("heading", { name: "Basic mode: text read and key facts found by code, no AI steps." })).toBeVisible();
  const totalMs = Date.now() - t1;
  expect(cloud).toHaveLength(0);
  writeFileSync(
    path.resolve(__dirname, "../../docs/submission/evidence/lowend-offline-basic.json"),
    JSON.stringify({ measuredAt: new Date().toISOString(), viewport: "360x640", cpuThrottle: "4x (CDP Emulation.setCPUThrottlingRate)", network: "offline", shellReloadMs: shellMs, ocrMs, imageToFactsMs: totalMs, cloudRequests: cloud.length }, null, 2) + "\n",
  );
});
