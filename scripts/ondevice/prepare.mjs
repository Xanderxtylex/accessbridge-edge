/**
 * One-time: open the dedicated test profile on the production alias and start the on-device model download
 * with a real click on "Prepare on-device model" (user activation). Waits up to AB_PREPARE_MINUTES (default 40)
 * and prints metadata only.  Usage: node scripts/ondevice/prepare.mjs
 */
import { PROFILE_DIR, deviceStatus, launchTestProfile } from "./profile.mjs";

const URL = process.env.SMOKE_URL ?? "https://accessbridge-ai-rho.vercel.app";
const minutes = Number(process.env.AB_PREPARE_MINUTES ?? 40);
console.log(`profile: ${PROFILE_DIR}`);
const ctx = await launchTestProfile();
const page = ctx.pages()[0] ?? (await ctx.newPage());
await page.goto(URL);
let s = await deviceStatus(page);
console.log("before:", JSON.stringify(s));
if (s.api && (s.availability === "downloadable" || s.availability === "downloading")) {
  await page.getByRole("radio", { name: /^Live AI/ }).check();
  const btn = page.getByRole("button", { name: "Prepare on-device model" });
  await btn.click();
  const until = Date.now() + minutes * 60_000;
  let last = "";
  while (Date.now() < until) {
    await page.waitForTimeout(15_000);
    s = await deviceStatus(page);
    const pct = await page.locator("#dl").getAttribute("value").catch(() => null);
    const line = `${s.availability} progress=${pct ?? "n/a"}`;
    if (line !== last) console.log(new Date().toISOString(), line);
    last = line;
    if (s.availability === "available") break;
  }
}
console.log("after:", JSON.stringify(await deviceStatus(page)));
await ctx.close();
