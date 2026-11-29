/**
 * UI audit: screenshots of every reachable screen and state at 1280 and 390 px, plus every visible string.
 *   UI_AUDIT=before|after npx playwright test tests/e2e/ui-audit.spec.ts --project=desktop
 * Writes artifacts/ui-audit/<phase>/<area>__<state>__<width>.png and strings-<phase>.json (collected per state).
 * Test doubles only (tests/e2e/support/fakes.ts): no real model, nothing sent to Google.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type Page, expect, test } from "@playwright/test";
import { NOTICE, fakeDeviceModel, mockCloud, noDeviceModel } from "./support/fakes";

const PHASE = process.env.UI_AUDIT ?? "";
test.skip(!PHASE, "set UI_AUDIT=before|after to run the UI audit");
test.describe.configure({ mode: "serial" });

const OUT = path.resolve(__dirname, "../../artifacts/ui-audit", PHASE || "x");
const strings: Record<string, string[]> = {};

/** Selectors and steps that differ between the old UI ("/") and the new one ("/app"). */
const UI =
  PHASE !== "before"
    ? {
        path: "/app",
        live: async () => {},
        processing: (p: Page, name: "auto" | "device" | "cloud") =>
          p.getByRole("radio", { name: { auto: /^Automatic/, device: /^This device only/, cloud: /^Cloud/ }[name] }).check(),
        notice: (p: Page) => p.getByLabel("Notice text", { exact: true }),
        analyse: (p: Page) => p.getByRole("button", { name: /^Make my checklist/ }),
        results: (p: Page) => p.getByRole("heading", { name: /steps?|checklist/i, level: 2 }).first(),
        basic: (p: Page) => p.getByRole("button", { name: /Read on this device|Basic reading/ }).first(),
        basicDone: (p: Page) => p.getByRole("heading", { name: "Basic reading" }),
        sample: async (p: Page) => {
          await p.goto("/app?sample=omitted");
        },
        recheck: (p: Page) => p.getByRole("button", { name: /Check .* in the cloud/ }),
        voiceTab: (p: Page) => p.getByRole("tab", { name: "Voice note" }),
      }
    : {
        path: "/",
        live: async (p: Page) => {
          const r = p.getByRole("radio", { name: /^Live AI/ });
          if (await r.isEnabled()) await r.check();
        },
        processing: (p: Page, name: "auto" | "device" | "cloud") =>
          p.getByRole("radio", { name: { auto: "Auto: on this device first", device: "On this device only", cloud: /^Cloud only/ }[name] }).check(),
        notice: (p: Page) => p.getByLabel("Notice text", { exact: true }),
        analyse: (p: Page) => p.getByRole("button", { name: "Analyse notice" }),
        results: (p: Page) => p.getByRole("heading", { name: /your checklist/i }),
        basic: (p: Page) => p.getByRole("button", { name: "Basic mode (no AI)" }),
        basicDone: (p: Page) => p.getByRole("heading", { name: "Basic mode: text read and key facts found by code, no AI steps." }),
        sample: async (p: Page) => {
          await p.goto("/");
          await p.locator("#src-sample").check();
          await p.locator("select").filter({ hasText: "Sample 2" }).selectOption("omitted");
          await p.getByRole("button", { name: "Load sample notice into the box" }).click();
        },
        recheck: (p: Page) => p.getByRole("button", { name: /^Re-check .* in the cloud$/ }),
        voiceTab: (p: Page) => p.getByRole("tab", { name: "Voice" }),
      };

async function capture(page: Page, area: string, state: string) {
  mkdirSync(OUT, { recursive: true });
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width > 800 ? 900 : 844 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT, `${area}__${state}__${width}.png`), fullPage: true });
  }
  const text = await page.evaluate(() => document.body.innerText);
  strings[`${area}__${state}`] = [...new Set(text.split("\n").map((s) => s.trim()).filter(Boolean))];
  await page.setViewportSize({ width: 1280, height: 900 });
}

async function open(page: Page) {
  await page.goto(UI.path);
  await page.waitForLoadState("networkidle");
  await UI.live(page);
}

test.afterAll(() => {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, `strings-${PHASE}.json`), JSON.stringify(strings, null, 2) + "\n");
});

test("audit", async ({ page, context }) => {
  test.setTimeout(10 * 60_000);
  const step = async (name: string, fn: () => Promise<void>) => {
    await test.step(name, async () => {
      try {
        await fn();
      } catch (e) {
        strings[`UNREACHABLE ${name}`] = [String(e).slice(0, 300)];
      }
    });
  };

  if (PHASE !== "before") {
    await step("landing", async () => {
      await page.goto("/");
      await capture(page, "landing", "default");
    });
  }

  await step("empty", async () => {
    await open(page);
    await capture(page, "workspace", "empty");
  });

  await step("loading (device, slow)", async () => {
    const p = await context.newPage();
    await fakeDeviceModel(p, 4000);
    await open(p);
    await UI.processing(p, "auto");
    await UI.notice(p).fill(NOTICE);
    await UI.analyse(p).click();
    await expect(p.getByText(/sentence \d+ of \d+|Checked \d+ of \d+|Analysing|Making your checklist|Reading/i).first()).toBeVisible({ timeout: 30_000 });
    await capture(p, "workspace", "loading");
    await p.close();
  });

  await step("result on device", async () => {
    const p = await context.newPage();
    await fakeDeviceModel(p);
    await mockCloud(p);
    await open(p);
    await UI.processing(p, "auto");
    await UI.notice(p).fill(NOTICE);
    await UI.analyse(p).click();
    await expect(UI.results(p)).toBeVisible({ timeout: 60_000 });
    await capture(p, "results", "on-device");
    await UI.recheck(p).click();
    await expect(p.getByText(/Mixed|this device and the cloud|Made in the cloud/i).first()).toBeVisible({ timeout: 60_000 });
    await capture(p, "results", "mixed");
    await p.close();
  });

  await step("cloud consent dialog", async () => {
    const p = await context.newPage();
    await noDeviceModel(p);
    await mockCloud(p);
    await open(p);
    await UI.processing(p, "auto");
    await UI.notice(p).fill(NOTICE);
    await UI.analyse(p).click();
    await expect(p.getByRole("button", { name: /Send/ }).first()).toBeVisible({ timeout: 15_000 });
    await capture(p, "dialog", "cloud-consent");
    await p.close();
  });

  await step("cloud result (needs review)", async () => {
    const p = await context.newPage();
    await noDeviceModel(p);
    await mockCloud(p);
    await open(p);
    await UI.processing(p, "cloud");
    await UI.notice(p).fill(NOTICE);
    await UI.analyse(p).click();
    await expect(UI.results(p)).toBeVisible({ timeout: 60_000 });
    await capture(p, "results", "cloud-needs-review");
    await p.close();
  });

  await step("error (cloud 503)", async () => {
    const p = await context.newPage();
    await noDeviceModel(p);
    await mockCloud(p, { status: 503 });
    await open(p);
    await UI.processing(p, "cloud");
    await UI.notice(p).fill(NOTICE);
    await UI.analyse(p).click();
    await expect(p.getByRole("alert").filter({ hasText: /.+/ }).first()).toBeVisible({ timeout: 60_000 });
    await capture(p, "workspace", "error");
    await p.close();
  });

  await step("sample (needs review / omissions)", async () => {
    const p = await context.newPage();
    await UI.sample(p);
    await UI.analyse(p).click();
    await expect(UI.results(p)).toBeVisible({ timeout: 30_000 });
    await capture(p, "results", "sample-omissions");
    await p.close();
  });

  await step("offline + device: offer", async () => {
    const p = await context.newPage();
    await fakeDeviceModel(p);
    await open(p);
    await UI.processing(p, "cloud");
    await expect(p.locator("html[data-analysis-cached='1']")).toBeAttached({ timeout: 15_000 });
    await p.context().setOffline(true);
    await UI.notice(p).fill(NOTICE);
    await UI.analyse(p).click();
    await expect(p.getByRole("button", { name: /this device/i }).first()).toBeVisible({ timeout: 15_000 });
    await capture(p, "dialog", "offline-offer-device");
    await p.context().setOffline(false);
    await p.close();
  });

  await step("offline, no device: banner and Basic", async () => {
    const p = await context.newPage();
    await noDeviceModel(p);
    await open(p);
    await expect(p.locator("html[data-analysis-cached='1']")).toBeAttached({ timeout: 15_000 });
    await p.context().setOffline(true);
    await UI.notice(p).fill(NOTICE);
    await capture(p, "workspace", "offline");
    await UI.basic(p).click();
    await expect(UI.basicDone(p)).toBeVisible({ timeout: 15_000 });
    await capture(p, "basic", "offline");
    await p.context().setOffline(false);
    await p.close();
  });

  await step("queue (offline voice note)", async () => {
    const p = await context.newPage();
    await noDeviceModel(p);
    await open(p);
    await p.context().setOffline(true);
    await UI.voiceTab(p).click();
    await p.locator('input[type=file][accept="audio/*"]').setInputFiles({ name: "announcement.webm", mimeType: "audio/webm", buffer: Buffer.from("synthetic") });
    await capture(p, "dialog", "save-voice-note");
    await p.getByRole("button", { name: /Save on this device|Save for later/ }).click();
    await capture(p, "workspace", "queue");
    await p.context().setOffline(false);
    await p.close();
  });
});
