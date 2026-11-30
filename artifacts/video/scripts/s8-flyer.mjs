// S8: a SYNTHETIC large-print flyer (plain white, black text) for the offline Basic reading take.
// Lagoon City University is fictional. Writes artifacts/video/s8-flyer.png and prints the expected facts.
// Then, unless --render-only: opens the LIVE site offline in Playwright's Chromium (no on-device model),
// reads the photo with Basic reading and checks that every expected date, amount and link was found. No recording.
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";

export const LINES = [
  "Apply for a hostel room on the student portal by 15/01/2027.",
  "Pay the hostel fee of NGN 45,000 at the bursary by 22/01/2027.",
  "Pay a key deposit of NGN 2,000 when you collect your key.",
  "Late applications close on 29/01/2027. The late fee is NGN 5,000.",
  "Questions: hostels@lagooncity.example",
];
export const EXPECT = ["15/01/2027", "22/01/2027", "29/01/2027", "45,000", "2,000", "5,000", "hostels@lagooncity.example"];

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}body{width:1560px;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif;padding:56px 64px}
h1{font-size:58px;font-weight:700;margin-bottom:6px}h2{font-size:38px;font-weight:400;margin-bottom:40px}
p{font-size:40px;line-height:1.35;margin-bottom:28px}small{display:block;font-size:24px;margin-top:30px}
</style></head><body><h1>LAGOON CITY UNIVERSITY</h1><h2>Hostel allocation notice</h2>
${LINES.map((l) => `<p>${l}</p>`).join("")}<small>SYNTHETIC SAMPLE. Fictional institution, not a real notice.</small></body></html>`;

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1560, height: 900 } });
await p.setContent(html);
await p.locator("body").screenshot({ path: "artifacts/video/s8-flyer.png" });
await b.close();
console.log("wrote artifacts/video/s8-flyer.png");
if (process.argv.includes("--render-only")) process.exit(0);

for (let run = 1; run <= 3; run++) {
  const ctx = await chromium.launchPersistentContext(mkdtempSync(path.join(os.tmpdir(), "ab-s8check-")), {
    headless: false,
    viewport: { width: 1280, height: 900 },
    args: ["--window-position=-2400,0"],
  });
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  const cloud = [];
  page.on("request", (r) => /:generateContent\b/.test(r.url()) && cloud.push(1));
  await page.goto("https://accessbridge-ai-rho.vercel.app/app");
  await page.getByRole("button", { name: /^Display/ }).click();
  await page.getByRole("button", { name: /Download offline reading/ }).click();
  await page.getByText("Offline reading is ready on this device.").waitFor({ timeout: 180_000 });
  await page.keyboard.press("Escape");
  await ctx.setOffline(true);
  await page.reload();
  await page.getByText("You're offline.").first().waitFor({ timeout: 30_000 });
  await page.getByRole("tab", { name: "Photo" }).click();
  const t0 = Date.now();
  await page.locator('input[type=file][accept="image/png,image/jpeg,image/webp"]').setInputFiles("artifacts/video/s8-flyer.png");
  await page.getByRole("region", { name: "Where this text came from" }).filter({ hasText: "on this device" }).waitFor({ timeout: 120_000 });
  await page.getByRole("button", { name: "Make my checklist" }).click();
  const sec = page.locator("section", { has: page.getByRole("heading", { name: "Basic reading" }) }).first();
  await sec.waitFor({ timeout: 60_000 });
  const ms = Date.now() - t0;
  const text = (await sec.innerText()).replace(/\s+/g, " ");
  const missing = EXPECT.filter((e) => !text.includes(e));
  console.log(`run ${run}: ${ms} ms, cloud ${cloud.length}, missing: ${missing.length ? missing.join(", ") : "none"}`);
  if (missing.length) console.log("  basic reading text:", text.slice(0, 600));
  await ctx.close();
}
