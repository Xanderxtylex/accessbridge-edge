/**
 * npm run smoke:ondevice — Chrome's REAL built-in model in the dedicated test profile.
 *  1. Alias: Auto and "On this device only" on the synthetic fixtures; on-device badge, zero generateContent, duration.
 *  2. Alias: "Re-check missing items in the cloud" and the Mixed label (sends only gap parts of a synthetic notice).
 *  3. Local dev server: drives /dev/eval and saves the metadata-only results JSON.
 * Writes docs/submission/evidence/ondevice-<date>.{json,md} and eval-<date>.json.
 */
import { type ChildProcess, spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { expect } from "@playwright/test";
import { EVAL_CASES } from "@/fixtures/eval";
import { ALIAS, ROOT, analyse, badge, deploymentId, openLive, test, watchNetwork, writeEvidence } from "./helpers";

test.describe.configure({ mode: "serial" });

const day = new Date().toISOString().slice(0, 10);
const runs: Record<string, unknown>[] = [];
let recheck: Record<string, unknown> | null = null;
let deviceStatus = "";

test.afterAll(() => {
  if (runs.length === 0 && !recheck) return; // e.g. only the eval was run: keep the earlier evidence file
  const id = deploymentId();
  writeEvidence(`ondevice-${day}`, { deployment: id, alias: ALIAS, deviceStatus, runs, recheck }, [
    `# On-device smoke (real Chrome built-in model): ${day}`,
    "",
    `Deployment ${id} on ${ALIAS}. Installed Chrome, dedicated test profile, Playwright (\`npm run smoke:ondevice\`). On-device status line: "${deviceStatus}". Metadata only.`,
    "",
    "| Notice | Processing | Badge | Steps shown | Produced on this device | generateContent requests | Duration (ms, click → checklist) | Re-check offered |",
    "|---|---|---|---|---|---|---|---|",
    ...runs.map((r) => `| ${r.caseId} | ${r.processing} | ${r.badge} | ${r.steps} | ${r.deviceLabels} | ${r.generateContent} | ${r.durationMs} | ${r.recheckOffered} |`),
    "",
    `Re-check: ${JSON.stringify(recheck)}`,
    "",
  ].join("\n"));
});

for (const c of EVAL_CASES)
  for (const processing of ["Auto: on this device first", "On this device only"] as const) {
    if (processing === "On this device only" && c.id !== "riverbend-registration") continue;
    test(`${c.id} — ${processing}: on-device badge, zero cloud requests`, async ({ page }) => {
      const net = watchNetwork(page);
      await openLive(page);
      await expect(page.locator("#device-status")).toContainText("ready on this computer", { timeout: 30_000 });
      deviceStatus = (await page.locator("#device-status").textContent())?.trim() ?? "";
      const t0 = await analyse(page, c.notice, processing);
      const done = page.getByRole("heading", { name: /your checklist/i });
      const failed = page.locator(".banner.bad[role=alert]");
      await expect(done.or(failed)).toBeVisible({ timeout: 10 * 60_000 });
      const durationMs = Date.now() - t0;
      const ok = await done.isVisible();
      const row = {
        caseId: c.id,
        processing,
        ok,
        error: ok ? null : (await failed.textContent())?.slice(0, 160),
        badge: ok ? await badge(page) : "",
        steps: ok ? await page.locator("ol.steps > li").count() : 0,
        deviceLabels: ok ? await page.locator("ol.steps").getByText("Produced on this device").count() : 0,
        generateContent: net.generateContent.length,
        durationMs,
        recheckOffered: ok ? await page.getByRole("button", { name: /^Re-check .* in the cloud$/ }).isVisible() : false,
      };
      runs.push(row);
      expect(net.generateContent).toHaveLength(0);
      if (ok) expect(row.badge.startsWith("On this device")).toBe(true);
    });
  }

test("re-check missing items in the cloud: only gap parts sent, Mixed label", async ({ page }) => {
  const net = watchNetwork(page);
  const hostel = EVAL_CASES.find((c) => c.id === "riverbend-hostel")!;
  await openLive(page);
  await expect(page.locator("#device-status")).toContainText("ready on this computer", { timeout: 30_000 });
  await analyse(page, hostel.notice, "Auto: on this device first");
  await expect(page.getByRole("heading", { name: /your checklist/i })).toBeVisible({ timeout: 10 * 60_000 });
  const btn = page.getByRole("button", { name: /^Re-check .* in the cloud$/ });
  if (!(await btn.isVisible())) {
    recheck = { offered: false, note: "no gaps after the on-device run" };
    return;
  }
  const disclosure = (await page.getByRole("region", { name: "Re-check missing items in the cloud" }).textContent()) ?? "";
  const parts = /only the (?:part|(\d+) parts)/.exec(disclosure);
  const chars = /\(([\d,]+) of ([\d,]+) characters\)/.exec(disclosure);
  const before = net.generateContent.length;
  const t0 = Date.now();
  await btn.click();
  await expect(page.getByRole("region", { name: /how this was produced/i })).toContainText(/Mixed|In the cloud|On this device/, { timeout: 120_000 });
  await page.waitForTimeout(1500);
  recheck = {
    offered: true,
    partsDisclosed: parts ? Number(parts[1] ?? 1) : null,
    charactersDisclosed: chars ? `${chars[1]} of ${chars[2]}` : null,
    generateContentStatuses: net.generateContent.slice(before),
    badgeAfter: await badge(page),
    durationMs: Date.now() - t0,
    steps: await page.locator("ol.steps > li").count(),
    cloudLabels: await page.locator("ol.steps").getByText("Produced in the cloud").count(),
    deviceLabels: await page.locator("ol.steps").getByText("Produced on this device").count(),
  };
  const statuses = net.generateContent.slice(before);
  if (statuses.some((s) => s === 401 || s === 403)) {
    // App Check refuses the automated browser (see smoke:prod). The re-check must then stop at the first refusal,
    // say so, and leave the on-device checklist unchanged.
    recheck = { ...recheck, status: "BLOCKED_IN_AUTOMATION" };
    expect(statuses).toHaveLength(1);
    await expect(page.getByText(/^Re-check failed:/)).toBeVisible();
    expect(recheck.cloudLabels).toBe(0);
    return;
  }
  expect(statuses.length).toBe(recheck.partsDisclosed);
  expect(recheck.badgeAfter).toMatch(/^Mixed/);
});

test("dev eval (/dev/eval on a local dev server): capture results JSON", async ({ page }) => {
  test.setTimeout(150 * 60_000);
  const port = 3300;
  let server: ChildProcess | null = null;
  // EVAL_CASES / EVAL_CONFIGS (comma-separated ids) narrow the matrix; default is the runner's selection.
  const caseIds = process.env.EVAL_CASES?.split(",").filter(Boolean);
  const configIds = process.env.EVAL_CONFIGS?.split(",").filter(Boolean);
  const out = path.join(ROOT, `docs/submission/evidence/eval-${day}${process.env.EVAL_TAG ? `.${process.env.EVAL_TAG}` : ""}.json`);
  const net = watchNetwork(page);
  const perRow: { row: number; generateContent: number[] }[] = [];
  let saved = 0;
  let lastCount = 0;
  // Saves after every new row, so a timeout or crash never loses finished rows.
  const save = async () => {
    const text = await page.locator("pre").textContent().catch(() => null);
    if (!text) return;
    const data = JSON.parse(text) as { rows: unknown[] };
    if (data.rows.length === saved) return;
    for (let i = saved; i < data.rows.length; i++) {
      perRow.push({ row: i, generateContent: net.generateContent.slice(lastCount) });
      lastCount = net.generateContent.length;
    }
    saved = data.rows.length;
    writeFileSync(out, JSON.stringify({ ...data, generateContentPerRow: perRow, generateContentTotal: net.generateContent.length }, null, 2) + "\n");
  };
  try {
    server = spawn("npx", ["next", "dev", "-p", String(port)], { cwd: ROOT, shell: true, stdio: "ignore" });
    await expect
      .poll(async () => (await fetch(`http://localhost:${port}/dev/eval`).catch(() => null))?.status ?? 0, { timeout: 180_000, intervals: [2000] })
      .toBe(200);
    await page.goto(`http://localhost:${port}/dev/eval`);
    await expect(page.getByText(/On-device model: available/)).toBeVisible({ timeout: 60_000 });
    if (caseIds)
      for (const box of await page.locator('input[id^="case-"]').all())
        await box.setChecked(caseIds.includes((await box.getAttribute("id"))!.slice(5)));
    if (configIds)
      for (const box of await page.locator('input[id^="cfg-"]').all())
        await box.setChecked(configIds.includes((await box.getAttribute("id"))!.slice(4)));
    await page.getByRole("button", { name: "Run selected" }).click();
    await expect(page.getByRole("status")).toHaveText(/Preparing|Running/, { timeout: 30_000 });
    const status = page.getByRole("status");
    const deadline = Date.now() + 145 * 60_000;
    while (Date.now() < deadline) {
      await save();
      if (/^\d+ result\(s\)\.$/.test(((await status.textContent()) ?? "").trim())) break;
      await page.waitForTimeout(5000);
    }
    await save();
    expect(saved).toBeGreaterThan(0);
    expect(net.generateContent, "Auto runs on a ready device must make no cloud requests").toHaveLength(0);
  } finally {
    await save().catch(() => {});
    if (server?.pid) spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"], { shell: true, stdio: "ignore" });
  }
});
