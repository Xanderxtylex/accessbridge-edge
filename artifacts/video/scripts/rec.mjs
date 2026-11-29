// Shared recording helpers: launch the dedicated test profile full-screen, capture the desktop with ffmpeg gdigrab,
// and log timeline events (seconds since capture start) for the edit. Never records keys or tokens.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { PROFILE_DIR } from "../../../scripts/ondevice/profile.mjs";

export const ALIAS = "https://accessbridge-ai-rho.vercel.app";
export const FF = path.join(
  process.env.LOCALAPPDATA,
  "Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.1-full_build/bin/ffmpeg.exe",
);
export const RAW = path.resolve("artifacts/video/raw");
mkdirSync(RAW, { recursive: true });

export async function launch({ devtools = false } = {}) {
  if (path.resolve(PROFILE_DIR).toLowerCase().includes(path.join("Google", "Chrome", "User Data").toLowerCase()))
    throw new Error("Refusing to use the normal Chrome profile.");
  return chromium.launchPersistentContext(PROFILE_DIR, {
    channel: "chrome",
    headless: false,
    viewport: null,
    ignoreDefaultArgs: ["--disable-component-update", "--disable-background-networking", "--disable-field-trial-config", "--disable-features", "--enable-automation"],
    args: [
      "--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,DestroyProfileOnBrowserClose,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,AvoidCorsURLLoaderRestartOnRedirect,TcpPortRandomizationWin",
      "--window-position=0,0",
      "--window-size=1920,1080",
      "--start-maximized",
      "--hide-crash-restore-bubble",
      "--no-default-browser-check",
      ...(devtools ? ["--auto-open-devtools-for-tabs"] : []),
    ],
  });
}

export function startCapture(name) {
  const file = path.join(RAW, `${name}.mkv`);
  const ff = spawn(FF, ["-y", "-hide_banner", "-loglevel", "error", "-f", "gdigrab", "-framerate", "30", "-draw_mouse", "1", "-i", "desktop",
    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-pix_fmt", "yuv420p", file], { stdio: ["pipe", "inherit", "inherit"] });
  const t0 = Date.now();
  const events = [];
  const mark = (label, extra = {}) => {
    const e = { t: +((Date.now() - t0) / 1000).toFixed(2), label, ...extra };
    events.push(e);
    console.log(new Date().toISOString().slice(11, 19), name, e);
  };
  const stop = async () => {
    mark("stop");
    ff.stdin.write("q");
    await new Promise((r) => ff.on("close", r));
    writeFileSync(path.join(RAW, `${name}.events.json`), JSON.stringify({ name, file, events }, null, 2));
  };
  return { mark, stop, file };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Counts generateContent requests (metadata only). */
export function watchCloud(page) {
  const log = [];
  page.on("request", (r) => /:generateContent\b/.test(r.url()) && log.push(r.method()));
  return log;
}
