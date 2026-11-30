// Re-run the take A1 notice (Try a sample flyer, Automatic) on the LIVE site with Chrome's real on-device model,
// after the dropped-condition fix. Records step text, status and condition chips (synthetic notice; metadata only).
// Writes docs/submission/evidence/recheck-a1-<deployment>.json. No screen recording.
import { writeFileSync } from "node:fs";
import { launchTestProfile } from "../../../scripts/ondevice/profile.mjs";

const ALIAS = "https://accessbridge-ai-rho.vercel.app";
const dep = process.argv[2] ?? "unknown";
const ctx = await launchTestProfile({ headless: false });
const page = ctx.pages()[0] ?? (await ctx.newPage());
const cloud = [];
page.on("request", (r) => /:generateContent\b/.test(r.url()) && cloud.push(r.method()));
const t0 = Date.now();
let result = { ok: false };
try {
  await page.goto(`${ALIAS}/app`);
  await page.locator("#device-status").filter({ hasText: "Ready on this device" }).waitFor({ timeout: 90_000 });
  await page.getByRole("button", { name: "Try a sample flyer" }).click();
  await page.getByText(/read the text in/).first().waitFor({ timeout: 240_000 });
  await page.getByRole("radio", { name: /^Automatic/ }).check();
  await page.getByRole("button", { name: "Make my checklist" }).click();
  await page.locator("ol.steps > li").first().waitFor({ timeout: 300_000 });
  await page.getByRole("button", { name: "Make my checklist" }).waitFor({ timeout: 600_000 });
  const steps = await page.locator("ol.steps > li").evaluateAll((lis) =>
    lis.map((li) => ({
      action: li.querySelector(".step-action, h3")?.textContent?.trim() ?? li.textContent.slice(0, 80),
      chips: [...li.querySelectorAll(".chip, .chips > *")].map((c) => c.textContent.trim()),
      status: /Check this step/.test(li.textContent) ? "Check this step" : /Found in your notice/.test(li.textContent) ? "Found in your notice" : /Not in your notice/.test(li.textContent) ? "Not in your notice" : "?",
      warning: (li.textContent.match(/This applies only to some people:[^.]*\.[^.]*\.|The notice gives this as an exemption[^.]*\.[^.]*\./) ?? [null])[0],
    })),
  );
  result = { ok: true, steps, stalled: await page.getByRole("button", { name: "Finish the rest in the cloud" }).isVisible() };
} catch (e) {
  result = { ok: false, error: e.message.split("\n")[0] };
} finally {
  const out = { measuredAt: new Date().toISOString(), deployment: dep, alias: ALIAS, notice: "public/samples/lagoon-city-registration-flyer.png (Try a sample flyer), Run on Automatic", generateContent: cloud.length, durationMs: Date.now() - t0, ...result };
  writeFileSync(`docs/submission/evidence/recheck-a1-${dep}.json`, JSON.stringify(out, null, 2) + "\n");
  console.log(JSON.stringify(out, null, 1));
  await ctx.close();
}
