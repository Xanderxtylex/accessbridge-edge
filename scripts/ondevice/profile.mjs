/**
 * Launch the DEDICATED on-device test profile (never the owner's normal Chrome profile) with installed Chrome.
 *
 * Profile: %LOCALAPPDATA%\AccessBridgeTestProfile (override with AB_TEST_PROFILE). Outside the repo.
 * Official requirements (developer.chrome.com/docs/ai/prompt-api, updated 2026-10-21): Prompt API on the web in
 * Chrome stable >= 148 with no flag; >= 22 GB free on the profile volume; GPU > 4 GB VRAM or 16 GB RAM + 4 cores.
 * Playwright's default switches disable component updates, background networking, field-trial config and the
 * OptimizationHints feature, which the on-device model download relies on, so those defaults are dropped here.
 */
import path from "node:path";
import { chromium } from "@playwright/test";

export const PROFILE_DIR = process.env.AB_TEST_PROFILE ?? path.join(process.env.LOCALAPPDATA ?? ".", "AccessBridgeTestProfile");

export async function launchTestProfile({ headless = false } = {}) {
  if (path.resolve(PROFILE_DIR).toLowerCase().includes(path.join("Google", "Chrome", "User Data").toLowerCase()))
    throw new Error("Refusing to use the normal Chrome profile.");
  return chromium.launchPersistentContext(PROFILE_DIR, {
    channel: "chrome",
    headless,
    viewport: { width: 1280, height: 900 },
    ignoreDefaultArgs: ["--disable-component-update", "--disable-background-networking", "--disable-field-trial-config", "--disable-features"],
    args: [
      // Playwright's own list minus OptimizationHints (needed for the on-device model)
      "--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,DestroyProfileOnBrowserClose,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,AvoidCorsURLLoaderRestartOnRedirect,TcpPortRandomizationWin",
    ],
  });
}

/** Metadata-only availability report for the test profile. */
export async function deviceStatus(page) {
  return page.evaluate(async () => {
    const lm = globalThis.LanguageModel;
    if (!lm) return { api: false };
    const availability = await lm.availability({
      expectedInputs: [{ type: "text", languages: ["en"] }],
      expectedOutputs: [{ type: "text", languages: ["en"] }],
    });
    return { api: true, availability, ua: navigator.userAgent.match(/Chrome\/\d+/)?.[0] };
  });
}
