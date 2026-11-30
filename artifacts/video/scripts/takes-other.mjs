// Other takes on the LIVE site, captured page-only (CDP screencast) with the browser window off-screen, so other
// windows on the desktop never appear. Usage: node artifacts/video/scripts/takes-other.mjs <s3|b|s7|s8> <take-name>
//  s3: landing page, slow scroll (installed Chrome, test profile).
//  b:  demo notice (Notice B) on the real on-device model, to show the ambiguous-date warning on step 1.
//  s7: sample flyer on the real on-device model, then Read all aloud with Alt+Shift+K; system audio by loopback.
//  s8: offline Basic reading of a photo in Playwright's Chromium (fresh profile, no on-device model).
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";
import { DEMO_NOTICE } from "./notices.mjs";
import { ALIAS, RAW, launch, sleep, startCapture, startScreencast, watchCloud } from "./rec.mjs";

const [kind, name = kind] = process.argv.slice(2);
const center = (l) => l.evaluate((e) => e.scrollIntoView({ block: "center" }));
let ctx;
let cap;
let result = "ok";
let cloud = [];

async function deviceReady(page) {
  await page.goto(`${ALIAS}/app`);
  await page.locator("#device-status").filter({ hasText: "Ready on this device" }).waitFor({ timeout: 90_000 });
  await page.getByRole("radio", { name: /^Automatic/ }).check();
}

try {
  if (kind === "s3") {
    ctx = await launch({ offscreen: true });
    const page = ctx.pages()[0] ?? (await ctx.newPage());
    await page.goto(ALIAS);
    await page.waitForLoadState("networkidle");
    await sleep(2000);
    cap = await startScreencast(page, name);
    await sleep(3000);
    const h = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    const steps = Math.max(300, Math.round(h / 3));
    for (let i = 1; i <= steps; i++) {
      await page.evaluate((y) => new Promise((r) => { scrollTo(0, y); requestAnimationFrame(() => requestAnimationFrame(r)); }), Math.round((h * i) / steps));
      await sleep(20);
    }
    cap.mark("bottom", { height: h });
    await sleep(2500);
    await page.evaluate(() => scrollTo({ top: 0, behavior: "smooth" }));
    await sleep(3000);
  } else if (kind === "b") {
    ctx = await launch({ offscreen: true });
    const page = ctx.pages()[0] ?? (await ctx.newPage());
    cloud = watchCloud(page);
    await deviceReady(page);
    cap = await startScreencast(page, name);
    await sleep(2000);
    await page.getByLabel("Notice text", { exact: true }).fill(DEMO_NOTICE);
    cap.mark("pasted");
    await sleep(3000);
    const make = page.getByRole("button", { name: "Make my checklist" });
    await center(make);
    await sleep(800);
    cap.mark("make_click");
    await make.click();
    const first = page.locator("ol.steps > li").first();
    await first.waitFor({ timeout: 300_000 });
    cap.mark("first_step", { text: (await first.innerText()).replace(/\s+/g, " ").slice(0, 220) });
    await center(first);
    await sleep(8000);
    cap.mark("warning_shown");
  } else if (kind === "s7") {
    const PY = process.env.LOOPBACK_PY;
    ctx = await launch({ offscreen: true });
    const page = ctx.pages()[0] ?? (await ctx.newPage());
    cloud = watchCloud(page);
    await deviceReady(page);
    await page.getByRole("button", { name: "Try a sample flyer" }).click();
    await page.getByText(/read the text in/).first().waitFor({ timeout: 240_000 });
    await page.getByRole("radio", { name: /^Automatic/ }).check();
    await page.getByRole("button", { name: "Make my checklist" }).click();
    await page.locator("ol.steps > li").first().waitFor({ timeout: 300_000 });
    await page.getByRole("button", { name: "Make my checklist" }).waitFor({ timeout: 600_000 });
    const heading = page.getByRole("heading", { name: "Your checklist" });
    await heading.evaluate((e) => e.scrollIntoView({ block: "start" }));
    await page.evaluate(() => scrollBy(0, -20));
    await sleep(1500);
    cap = await startScreencast(page, name);
    cap.mark("ready", { steps: await page.locator("ol.steps > li").count() });
    let rec = null;
    if (PY) {
      rec = spawn(PY, ["-I", "artifacts/video/scripts/loopback.py", `${RAW}/${name}-speech.wav`, "40"], { stdio: ["ignore", "pipe", "inherit"] });
      await new Promise((r) => rec.stdout.once("data", r));
      cap.mark("audio_start");
    }
    await sleep(2500);
    cap.mark("read_all_key");
    await page.keyboard.press("Alt+Shift+KeyK");
    await sleep(18_000);
    await page.keyboard.press("Alt+Shift+KeyK");
    cap.mark("read_all_paused");
    await sleep(1500);
    if (rec) {
      writeFileSync(`${RAW}/${name}-speech.wav.stop`, "");
      await new Promise((r) => rec.on("close", r));
    }
  } else if (kind === "s8") {
    const dir = mkdtempSync(path.join(os.tmpdir(), "ab-s8-"));
    ctx = await chromium.launchPersistentContext(dir, {
      headless: false,
      viewport: null,
      ignoreDefaultArgs: ["--enable-automation", "--no-sandbox"],
      args: ["--window-position=0,0", "--window-size=1920,1080", "--start-maximized", "--force-device-scale-factor=1.25"],
    });
    const page = ctx.pages()[0] ?? (await ctx.newPage());
    cloud = watchCloud(page);
    await page.goto(`${ALIAS}/app`);
    await page.getByRole("button", { name: /^Display/ }).click();
    await page.getByRole("button", { name: /Download offline reading/ }).click();
    await page.getByText("Offline reading is ready on this device.").waitFor({ timeout: 180_000 });
    await page.keyboard.press("Escape");
    await sleep(1000);
    await ctx.setOffline(true);
    await page.reload();
    await page.getByText("You're offline.").first().waitFor({ timeout: 30_000 });
    await sleep(1500);
    cap = startCapture(name);
    await sleep(3000);
    cap.mark("offline_banner");
    await page.getByRole("tab", { name: "Photo" }).click();
    await sleep(2000);
    const t0 = Date.now();
    cap.mark("photo_added");
    await page.locator('input[type=file][accept="image/png,image/jpeg,image/webp"]').setInputFiles("artifacts/video/s8-flyer.png");
    await page.getByRole("region", { name: "Where this text came from" }).filter({ hasText: "on this device" }).waitFor({ timeout: 120_000 });
    cap.mark("text_read", { ms: Date.now() - t0 });
    const make = page.getByRole("button", { name: "Make my checklist" });
    await center(make);
    await make.click();
    const h = page.getByRole("heading", { name: "Basic reading" });
    await h.waitFor({ timeout: 60_000 });
    const expect = ["15/01/2027", "22/01/2027", "29/01/2027", "45,000", "2,000", "5,000", "hostels@lagooncity.example"];
    const found = (await page.locator("section", { has: h }).first().innerText()).replace(/\s+/g, " ");
    cap.mark("basic_reading", { ms: Date.now() - t0, missing: expect.filter((e) => !found.includes(e)) });
    await center(h);
    await sleep(2500);
    await page.mouse.wheel(0, 500);
    await sleep(5000);
  }
} catch (e) {
  result = "error: " + e.message.split("\n")[0];
  cap?.mark("error", { message: result });
} finally {
  cap?.mark("end", { cloudRequests: cloud.length, result });
  await cap?.stop();
  await ctx?.close();
}
console.log("RESULT", kind, result, "cloud", cloud.length);
