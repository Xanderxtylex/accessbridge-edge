// Trial runs on the LIVE site with Chrome's real built-in model (dedicated test profile).
// Prints synthetic step text, timings and generateContent counts. Never prints keys or tokens.
// Usage: node artifacts/video/scripts/explore.mjs [flyer|demo|both]
import { launchTestProfile } from "../../../scripts/ondevice/profile.mjs";
import { DEMO_NOTICE, ASK_FOUND, ASK_NOT_SAID } from "./notices.mjs";

const ALIAS = "https://accessbridge-ai-rho.vercel.app";
const which = process.argv[2] ?? "both";
const ctx = await launchTestProfile({ headless: false });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function run(kind) {
  const page = await ctx.newPage();
  const gc = [];
  page.on("request", (r) => /:generateContent\b/.test(r.url()) && gc.push(r.method()));
  await page.goto(`${ALIAS}/app`);
  await page.getByRole("group", { name: "Run on" }).waitFor();
  await page.locator("#device-status").filter({ hasText: "Ready on this device" }).waitFor({ timeout: 60_000 });
  if (kind === "flyer") {
    const t = Date.now();
    await page.getByRole("button", { name: "Try a sample flyer" }).click();
    await page.getByText(/read the text in/).first().waitFor({ timeout: 180_000 });
    log("source:", await page.getByText(/read the text in/).first().innerText());
    log("flyer OCR ms", Date.now() - t);
    await page.waitForTimeout(500);
  } else {
    await page.getByLabel("Notice text", { exact: true }).fill(DEMO_NOTICE);
  }
  await page.getByRole("radio", { name: /^Automatic/ }).check();
  const t0 = Date.now();
  await page.getByRole("button", { name: "Make my checklist" }).click();
  let first = null;
  await page.locator("ol.steps > li").first().waitFor({ timeout: 300_000 }).then(() => (first = Date.now() - t0)).catch(() => {});
  log(kind, "first step ms", first);
  await page.getByRole("button", { name: "Make my checklist" }).waitFor({ timeout: 600_000 }).catch(() => log("TIMEOUT"));
  log(kind, "done ms", Date.now() - t0, "generateContent", gc.length);
  const steps = await page.locator("ol.steps > li").allInnerTexts();
  steps.forEach((s, i) => log(`STEP ${i + 1}:`, s.replace(/\s+/g, " ").slice(0, 300)));
  log("stalled?", await page.getByRole("button", { name: "Finish the rest in the cloud" }).isVisible());
  log("unknowns section?", await page.getByRole("heading", { name: "What the notice doesn't say" }).isVisible());
  if (kind === "demo") {
    for (const q of [ASK_FOUND, ASK_NOT_SAID]) {
      const box = page.getByLabel("Your question");
      await box.fill(q);
      const ta = Date.now();
      await page.getByRole("button", { name: /^Ask$/ }).click();
      await page.getByRole("button", { name: /^Ask$/ }).waitFor({ timeout: 180_000 });
      await page.waitForTimeout(800);
      const out = await box.locator("xpath=ancestor::section[1]").locator('[role="status"]').last().innerText();
      log("ASK", q, Date.now() - ta, "ms =>", out.replace(/\s+/g, " ").slice(0, 300));
    }
    log("generateContent after ask", gc.length);
  }
  await page.screenshot({ path: `artifacts/video/raw/explore-${kind}.png`, fullPage: true });
  await page.close();
}

try {
  if (which !== "demo") await run("flyer");
  if (which !== "flyer") await run("demo");
} finally {
  await ctx.close();
}
