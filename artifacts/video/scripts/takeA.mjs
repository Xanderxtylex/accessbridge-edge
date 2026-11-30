// Take A (S4, S5 highlight, S6 Ask, S7 Read all aloud): sample flyer on the LIVE site, real on-device model,
// DevTools Network filtered to generateContent. Usage: node artifacts/video/scripts/takeA.mjs <take-name>
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { ALIAS, RAW, launch, sleep, startCapture, watchCloud } from "./rec.mjs";

const name = process.argv[2] ?? "takeA";
const PY = process.env.LOOPBACK_PY;
const ctx = await launch({ devtools: true });
const page = ctx.pages()[0] ?? (await ctx.newPage());
const cloud = watchCloud(page);
await page.goto(`${ALIAS}/app`);
await page.locator("#device-status").filter({ hasText: "Ready on this device" }).waitFor({ timeout: 90_000 });
await sleep(1500);
const cap = startCapture(name);
const center = (l) => l.evaluate((e) => e.scrollIntoView({ behavior: "smooth", block: "center" }));
let result = "ok";
try {
  await sleep(2500);
  cap.mark("flyer_click");
  await page.getByRole("button", { name: "Try a sample flyer" }).click();
  await page.getByText(/read the text in/).first().waitFor({ timeout: 240_000 });
  cap.mark("flyer_read", { source: (await page.getByText(/read the text in/).first().innerText()).split(".")[0] });
  await sleep(2500);
  const auto = page.getByRole("radio", { name: /^Automatic/ });
  await center(auto);
  await sleep(1200);
  await auto.check();
  await sleep(1500);
  const make = page.getByRole("button", { name: "Make my checklist" });
  await center(make);
  await sleep(1000);
  cap.mark("make_click");
  await make.click();
  await page.locator("ol.steps > li").first().waitFor({ timeout: 300_000 });
  cap.mark("first_step");
  await center(page.locator("ol.steps > li").first());
  // Mark each new step as it appears (so the edit never cuts a step mid-appearance).
  let seen = 1;
  const end = Date.now() + 600_000;
  while (Date.now() < end) {
    const n = await page.locator("ol.steps > li").count();
    if (n > seen) {
      cap.mark("step", { n });
      seen = n;
    }
    if (await page.getByRole("button", { name: "Make my checklist" }).isVisible()) break;
    await sleep(250);
  }
  const stalled = await page.getByRole("button", { name: "Finish the rest in the cloud" }).isVisible();
  cap.mark("done", { steps: await page.locator("ol.steps > li").count(), cloudRequests: cloud.length, stalled });
  await sleep(2000);

  // S5: Show where it says this on step 2 (deadline step)
  const step = page.locator("ol.steps > li").nth(1);
  await center(step);
  await sleep(1500);
  cap.mark("show_where");
  await step.getByRole("button", { name: /Show where it says this/ }).click();
  await sleep(4500);
  cap.mark("show_where_done");

  // S6: Ask about this notice
  for (const q of ["Where do I pay the acceptance fee?", "Is there parking on campus?"]) {
    const box = page.getByLabel("Your question");
    await center(box);
    await sleep(1200);
    await box.click();
    await box.pressSequentially(q, { delay: 45 });
    await sleep(600);
    cap.mark("ask_click", { q });
    await page.getByRole("button", { name: /^Ask/ }).first().click();
    const sec = box.locator("xpath=ancestor::section[1]");
    await sec.locator('[role="status"]').last().filter({ hasText: /\S/ }).waitFor({ timeout: 240_000 });
    cap.mark("ask_answer", { text: (await sec.locator('[role="status"]').last().innerText()).replace(/\s+/g, " ").slice(0, 200) });
    await center(sec.locator('[role="status"]').last());
    await sleep(4000);
    await box.fill("");
  }

  // S7: Read all aloud with Alt+Shift+K, system audio captured by WASAPI loopback
  await page.evaluate(() => document.activeElement?.blur());
  const first = page.getByRole("heading", { name: "Your checklist" });
  await center(first);
  await sleep(1500);
  let rec = null;
  if (PY) {
    rec = spawn(PY, ["-I", "artifacts/video/scripts/loopback.py", `${RAW}/${name}-speech.wav`, "40"], { stdio: ["ignore", "pipe", "inherit"] });
    await new Promise((r) => rec.stdout.once("data", r));
    cap.mark("audio_start");
  }
  cap.mark("read_all_key");
  await page.keyboard.press("Alt+Shift+KeyK");
  await sleep(3000);
  await center(page.locator("ol.steps > li").first());
  await sleep(13_000);
  await page.keyboard.press("Alt+Shift+KeyK");
  cap.mark("read_all_paused");
  await sleep(1500);
  if (rec) {
    writeFileSync(`${RAW}/${name}-speech.wav.stop`, "");
    await new Promise((r) => rec.on("close", r));
  }
} catch (e) {
  result = "error: " + e.message.split("\n")[0];
  cap.mark("error", { message: result });
} finally {
  cap.mark("end", { cloudRequests: cloud.length, result });
  await cap.stop();
  await ctx.close();
}
console.log("RESULT", result, "cloud", cloud.length);
