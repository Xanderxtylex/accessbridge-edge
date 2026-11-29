/**
 * Design-law guards on every main screen and state (production build), plus proof that each guard catches an
 * injected violation. Test doubles only: nothing is sent to Google.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { type Page, expect, test } from "@playwright/test";
import { NOTICE, fakeDeviceModel, mockCloud, noDeviceModel } from "./support/fakes";
import { allGuards, axeSerious, bannedWords, motionUnderReduced, primaryButtons, sidewaysScroll, smallTargets } from "./support/guards";

test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "guards set their own viewports"));

const report: Record<string, unknown> = {};
test.afterAll(() => {
  writeFileSync(path.resolve(__dirname, "../../docs/submission/evidence/ui-guards.json"), JSON.stringify(report, null, 2) + "\n");
});

type Screen = { name: string; open: (p: Page) => Promise<void> };

const SCREENS: Screen[] = [
  { name: "landing", open: async (p) => void (await p.goto("/")) },
  {
    name: "workspace",
    open: async (p) => {
      await noDeviceModel(p);
      await p.goto("/app");
    },
  },
  {
    name: "results",
    open: async (p) => {
      await fakeDeviceModel(p);
      await mockCloud(p);
      await p.goto("/app");
      await p.getByLabel("Notice text", { exact: true }).fill(NOTICE);
      await p.getByRole("button", { name: "Make my checklist" }).click();
      await expect(p.getByRole("heading", { name: "Your checklist" })).toBeFocused({ timeout: 30_000 });
      await expect(p.getByRole("button", { name: "Read all aloud" })).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "basic",
    open: async (p) => {
      await noDeviceModel(p);
      await p.goto("/app");
      await p.getByLabel("Notice text", { exact: true }).fill(NOTICE);
      await p.getByRole("button", { name: "Read without AI" }).click();
      await expect(p.getByRole("heading", { name: "Basic reading" })).toBeVisible();
    },
  },
  {
    name: "cloud-dialog",
    open: async (p) => {
      await noDeviceModel(p);
      await mockCloud(p);
      await p.goto("/app");
      await p.getByLabel("Notice text", { exact: true }).fill(NOTICE);
      await p.getByRole("button", { name: "Make my checklist" }).click();
      await expect(p.getByRole("dialog", { name: "Send to the cloud?" })).toBeVisible();
    },
  },
];

for (const s of SCREENS)
  for (const contrast of ["normal", "high"] as const)
    test(`guards: ${s.name} (${contrast} contrast)`, async ({ page }) => {
      test.setTimeout(90_000);
      const results: Record<string, unknown> = {};
      for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        if (width === 320) {
          await page.addInitScript((c) => localStorage.setItem("accessbridge.display.v1", JSON.stringify({ contrast: c })), contrast);
          await s.open(page);
        }
        await page.waitForTimeout(200);
        const g = await allGuards(page);
        results[width] = g;
        expect(g.banned, `banned words at ${width}px`).toEqual([]);
        expect(g.sideways, `sideways scroll at ${width}px`).toEqual([]);
        expect(g.primary, `primary buttons at ${width}px`).toEqual([]);
        expect(g.targets, `small targets at ${width}px`).toEqual([]);
        expect(g.axe, `axe serious/critical at ${width}px`).toEqual([]);
      }
      report[`${s.name}/${contrast}`] = results;
    });

test("guards: motion is off under prefers-reduced-motion and under the app's setting", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/app");
  await page.waitForTimeout(300);
  expect(await motionUnderReduced(page)).toEqual([]);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => (document.documentElement.dataset.motion = "reduced"));
  await page.waitForTimeout(100);
  expect(await motionUnderReduced(page)).toEqual([]);
  report.motion = "pass";
});

test("guards catch injected violations (each guard proven once)", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/app");
  // Inject only after hydration and the idle warm-up, so nothing re-renders the injected nodes away.
  await page.waitForLoadState("networkidle");
  await expect(page.locator("html[data-analysis-cached='1']")).toBeAttached({ timeout: 15_000 });
  await page.evaluate(() => {
    const box = document.createElement("div");
    box.innerHTML = `
      <p>Produced by Gemini Nano in 41 ms via inference_source</p>
      <div style="width:2000px;height:10px"></div>
      <button class="btn">Extra primary</button>
      <button class="btn btn-secondary" style="min-height:20px;height:20px;min-width:20px;width:20px;padding:0">x</button>
      <p style="color:#ddd;background:#fff">Low contrast text for axe</p>
      <div class="injected-motion" style="transition: opacity 1s">moving</div>`;
    box.id = "injected-violations";
    document.body.appendChild(box);
  });
  const proof = {
    banned: await bannedWords(page),
    sideways: await sidewaysScroll(page),
    primary: await primaryButtons(page),
    targets: await smallTargets(page),
    axe: await axeSerious(page),
  };
  await page.emulateMedia({ reducedMotion: "reduce" });
  const motion = await motionUnderReduced(page);
  for (const [k, v] of Object.entries(proof)) expect(v.length, `${k} guard caught the injected violation`).toBeGreaterThan(0);
  expect(motion.some((m) => m.includes("injected-motion"))).toBe(true);
  report.injectedViolationsCaught = { ...Object.fromEntries(Object.entries(proof).map(([k, v]) => [k, v.length])), motion: motion.length };
});
