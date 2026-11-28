/**
 * Shared helpers for the LIVE suites (smoke:prod against the alias, smoke:ondevice with the real Chrome model).
 * Everything recorded is metadata: statuses, counts, durations, labels. Never notice text, keys or tokens.
 */
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type BrowserContext, type Page, test as base } from "@playwright/test";
import { launchTestProfile } from "../../scripts/ondevice/profile.mjs";

export const ALIAS = process.env.SMOKE_URL ?? "https://accessbridge-ai-rho.vercel.app";
export const ROOT = path.resolve(__dirname, "../..");

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Hash of the public web key from .env.local, never the value itself. */
export function knownKeyHash(): string | null {
  const f = path.join(ROOT, ".env.local");
  if (!existsSync(f)) return null;
  const line = readFileSync(f, "utf8").split(/\r?\n/).find((l) => l.startsWith("NEXT_PUBLIC_FIREBASE_API_KEY="));
  if (!line) return null;
  return sha256(line.slice(line.indexOf("=") + 1).replace(/^["']|["']$/g, "").trim());
}

export function deploymentId(): string {
  try {
    const out = execSync(`npx vercel inspect ${new URL(ALIAS).host} 2>&1`, { cwd: ROOT, timeout: 60_000, env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" } })
      .toString()
      .replace(/\u001b\[[0-9;]*m/g, "");
    return /\bid\s+(dpl_[A-Za-z0-9]+)/.exec(out)?.[1] ?? "unknown";
  } catch {
    return "unknown";
  }
}

/** One persistent context on the dedicated test profile for the whole worker (Chrome allows one instance per profile). */
export const test = base.extend<{ page: Page }, { profile: BrowserContext }>({
  profile: [
    async ({}, provide) => {
      const ctx: BrowserContext = await launchTestProfile({ headless: false });
      await provide(ctx);
      await ctx.close();
    },
    { scope: "worker" },
  ],
  page: async ({ profile }, provide) => {
    await profile.setOffline(false);
    const page = await profile.newPage();
    await provide(page);
    await profile.setOffline(false);
    await page.close();
  },
});

export interface NetLog {
  generateContent: number[];
  exchange: number[];
}

/** Counts AI-endpoint requests and their statuses on a page. */
export function watchNetwork(page: Page): NetLog {
  const log: NetLog = { generateContent: [], exchange: [] };
  page.on("requestfinished", async (req) => {
    const u = req.url();
    const status = (await req.response())?.status() ?? 0;
    if (/:generateContent\b/.test(u) && req.method() === "POST") log.generateContent.push(status);
    if (/exchangeRecaptchaEnterpriseToken|exchangeDebugToken/.test(u) && req.method() === "POST") log.exchange.push(status);
  });
  page.on("requestfailed", (req) => {
    if (/:generateContent\b/.test(req.url())) log.generateContent.push(-1);
  });
  return log;
}

export function writeEvidence(name: string, data: unknown, md: string) {
  const dir = path.join(ROOT, "docs/submission/evidence");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(data, null, 2) + "\n");
  writeFileSync(path.join(dir, `${name}.md`), md);
}

export async function openLive(page: Page, url = ALIAS) {
  await page.goto(url);
  await page.getByRole("radio", { name: /^Live AI/ }).check();
}

export async function analyse(page: Page, notice: string, processing: "Auto: on this device first" | "On this device only" | RegExp) {
  await page.getByRole("radio", { name: processing }).check();
  await page.getByLabel("Notice text", { exact: true }).fill(notice);
  const t0 = Date.now();
  await page.getByRole("button", { name: "Analyse notice" }).click();
  return t0;
}

export async function badge(page: Page): Promise<string> {
  return (await page.getByRole("region", { name: /how this was produced/i }).locator("strong").first().textContent())?.trim() ?? "";
}
