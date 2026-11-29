/**
 * npm run smoke:prod — production smoke against the alias, in installed Chrome on the dedicated test profile.
 * Writes docs/submission/evidence/smoke-<deploymentId>.{json,md}. Metadata only.
 */
import { expect } from "@playwright/test";
import { HOSTEL_NOTICE } from "@/fixtures/eval";
import { ALIAS, analyse, badge, deploymentId, knownKeyHash, openLive, sha256, test, waitDone, watchNetwork, writeEvidence } from "./helpers";

test.describe.configure({ mode: "serial" });

const R: Record<string, unknown> = {};
const checks: { name: string; pass: boolean; detail: string }[] = [];
const check = (name: string, pass: boolean, detail: string) => {
  checks.push({ name, pass, detail });
  return pass;
};

test.afterAll(() => {
  const id = deploymentId();
  const at = new Date().toISOString();
  writeEvidence(`smoke-${id}`, { deployment: id, alias: ALIAS, at, checks, ...R }, [
    `# Production smoke: ${id}`,
    "",
    `Alias ${ALIAS}, run ${at}. Installed Chrome, dedicated test profile, Playwright (\`npm run smoke:prod\`). Metadata only.`,
    "",
    "| Check | Result | Detail |",
    "|---|---|---|",
    ...checks.map((c) => `| ${c.name} | ${c.pass ? "PASS" : "**FAIL**"} | ${c.detail.replace(/\|/g, "/")} |`),
    "",
    `DevTools issues (CDP Audits.issueAdded on page load): ${JSON.stringify(R.devtoolsIssues ?? [])}`,
    "",
  ].join("\n"));
});

test("static: status codes, no source maps, one known public key, no debug token", async ({ request }) => {
  const st = async (p: string) => (await request.get(ALIAS + p, { maxRedirects: 0 })).status();
  for (const p of ["/", "/app", "/how-we-check"]) check(`${p} returns 200`, (await st(p)) === 200, `${await st(p)}`);
  for (const p of ["/dev/hybrid", "/dev/eval"]) check(`${p} returns 404`, (await st(p)) === 404, `${await st(p)}`);

  // Crawl every page's JS: the landing ships no Firebase code; the workspace (/app) carries the one public web key.
  const html = (await Promise.all(["/", "/app", "/how-we-check"].map(async (p) => (await request.get(ALIAS + p)).text()))).join("\n");
  const seen = new Set<string>();
  const queue = [...html.matchAll(/\/_next\/static\/[^"'\s)]+?\.js/g)].map((m) => m[0]);
  let all = html;
  while (queue.length) {
    const j = queue.shift()!;
    if (seen.has(j)) continue;
    seen.add(j);
    const body = await (await request.get(ALIAS + j)).text();
    all += "\n" + body;
    for (const m of body.matchAll(/(?:\/_next\/)?static\/chunks\/[A-Za-z0-9_.~-]+\.js/g)) {
      const p = m[0].startsWith("/_next/") ? m[0] : "/_next/" + m[0];
      if (!seen.has(p)) queue.push(p);
    }
  }
  const mapStatuses = await Promise.all([...seen].map((j) => st(j + ".map")));
  check("no sourceMappingURL in served JS", !/sourceMappingURL/.test(all), `${seen.size} JS files`);
  check(".map requests blocked", mapStatuses.every((s) => s === 403 || s === 404), `statuses ${[...new Set(mapStatuses)].join(",")}`);
  const keys = [...new Set(all.match(/AIza[0-9A-Za-z_-]{30,}/g) ?? [])];
  const known = knownKeyHash();
  check("exactly one AIza string, equal to NEXT_PUBLIC_FIREBASE_API_KEY", keys.length === 1 && known !== null && sha256(keys[0]) === known, `distinct=${keys.length}, matchesEnv=${known !== null && keys.every((k) => sha256(k) === known)}`);
  check("no debug-token string", !/FIREBASE_APPCHECK_DEBUG_TOKEN|ACCESSBRIDGE_DEV_PROBE/.test(all), "searched all served JS + HTML");
  expect(checks.every((c) => c.pass)).toBe(true);
});

test("DevTools issues on page load are recorded (CDP Audits)", async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  const issues: unknown[] = [];
  cdp.on("Audits.issueAdded", (payload) => {
    const e = payload as unknown as { issue: { code: string; details: Record<string, unknown> } };
    const d = e.issue.details;
    const kind = Object.keys(d)[0];
    const detail = d[kind] as Record<string, unknown>;
    // keep only non-identifying fields
    const keep = Object.fromEntries(
      Object.entries(detail ?? {}).filter(([k, v]) => typeof v !== "object" && !/url|token|request/i.test(k)),
    );
    issues.push({ code: e.issue.code, kind, ...keep, url: (detail as { request?: { url?: string } })?.request?.url?.replace(/\?.*$/, "") });
  });
  await cdp.send("Audits.enable");
  await page.goto(ALIAS + "/app");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(3000);
  R.devtoolsIssues = issues;
  check("DevTools issues read", true, `${issues.length} issue(s): ${issues.map((i) => (i as { code: string }).code).join(", ") || "none"}`);
});

test("Cloud only: App Check exchange 200, no debug token, generateContent 200, cloud badge", async ({ page }) => {
  const net = watchNetwork(page);
  const consoleDebug: string[] = [];
  page.on("console", (m) => /debug token/i.test(m.text()) && consoleDebug.push("debug-token message"));
  await openLive(page);
  await analyse(page, HOSTEL_NOTICE, /^Cloud only/);
  const { ok, error } = await waitDone(page, 90_000);
  await page.waitForTimeout(1000);
  const b = ok ? await badge(page) : "";
  const errorText = ok ? null : error;
  // reCAPTCHA Enterprise scores an automated (WebDriver/CDP) browser as a bot, so App Check refuses it with 403.
  // That is App Check working; it is recorded as BLOCKED, never as a pass, and the cloud path then needs a human run.
  const blockedByAppCheck = net.exchange.length > 0 && net.exchange.every((s) => s === 403);
  R.cloud = { ok, badge: b, errorText, generateContent: net.generateContent, exchange: net.exchange, blockedByAppCheck };
  check("no debug-token console message", consoleDebug.length === 0, `${consoleDebug.length}`);
  if (blockedByAppCheck) {
    R.cloudStatus = "BLOCKED_IN_AUTOMATION";
    check(
      "Cloud only: App Check refused the automated browser (403); app failed safely",
      !ok && /App Check/.test(errorText ?? "") && net.generateContent.every((s) => s !== 200),
      `exchange ${net.exchange.join(",")}; generateContent ${net.generateContent.join(",") || "none"}; banner: ${errorText}. Cloud path NOT verified by this run: needs a human (non-automated) browser.`,
    );
  } else {
    check("Cloud only produced a checklist", ok, ok ? "checklist shown" : `error banner: ${errorText}`);
    check("App Check token exchange 200", net.exchange.length > 0 && net.exchange.every((s) => s === 200), `exchange statuses ${net.exchange.join(",") || "none seen (cached token)"}`);
    check("Cloud only shows the cloud badge", b.startsWith("In the cloud"), b);
    check("generateContent returns 200", net.generateContent.length === 1 && net.generateContent[0] === 200, `statuses ${net.generateContent.join(",")}`);
  }
  expect(checks.filter((c) => !c.pass).map((c) => c.name)).toEqual([]);
});

test("offline + Cloud only: safe failure or 'Run on this device?' offer; offline + Auto follows F2", async ({ page }) => {
  const net = watchNetwork(page);
  await openLive(page);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("#device-status")).not.toContainText("Checking this device", { timeout: 30_000 });
  const ready = (await page.locator("#device-status").textContent())?.includes("Ready on this device") ?? false;
  // The analysis code is lazy-loaded and warmed when the page is idle; wait for it before cutting the connection.
  await expect(page.locator("html[data-analysis-cached='1']")).toBeAttached({ timeout: 30_000 });
  await page.context().setOffline(true);
  await page.getByRole("radio", { name: /^Cloud/ }).check();
  await page.getByLabel("Notice text", { exact: true }).fill(HOSTEL_NOTICE);
  await page.getByRole("button", { name: "Make my checklist" }).click();
  if (ready) {
    const offer = page.getByRole("dialog", { name: "Use this device instead?" });
    await expect(offer).toBeVisible();
    check("offline Cloud offers 'Use this device instead?'", true, "device model ready");
    await offer.getByRole("button", { name: "Cancel" }).click();
  } else {
    await expect(page.getByRole("heading", { name: "Basic reading" })).toBeVisible();
    check("offline Cloud with no device model: Basic reading on this device, nothing sent", true, "Basic reading shown");
  }
  await page.getByRole("radio", { name: /^Automatic/ }).check();
  await page.getByRole("button", { name: "Make my checklist" }).click();
  if (ready) {
    // Progressive results: the first checked steps appear while the rest continue. F2 is shown by the first step
    // made on this device; the full 13-sentence run can take several minutes (05-on-device-eval.md).
    await expect(page.locator("ol.steps").getByText("Made on this device").first()).toBeVisible({ timeout: 300_000 });
    const b = await badge(page);
    check("offline Automatic makes steps on this device (F2), shown as they arrive", b.startsWith("On this device"), b);
    await page.getByRole("button", { name: "Cancel" }).click();
  } else {
    await expect(page.getByRole("heading", { name: "Basic reading" })).toBeVisible();
    check("offline Automatic without device model: Basic reading (F2 not applicable)", true, "no model");
  }
  check("offline: zero successful generateContent", net.generateContent.every((s) => s !== 200), `statuses ${net.generateContent.join(",") || "none"}`);
  R.offline = { deviceReady: ready, generateContent: net.generateContent };
});
