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

export async function launch({ devtools = false, offscreen = false } = {}) {
  if (path.resolve(PROFILE_DIR).toLowerCase().includes(path.join("Google", "Chrome", "User Data").toLowerCase()))
    throw new Error("Refusing to use the normal Chrome profile.");
  return chromium.launchPersistentContext(PROFILE_DIR, {
    channel: "chrome",
    headless: false,
    viewport: offscreen ? { width: 1280, height: 720 } : null,
    ...(offscreen ? { deviceScaleFactor: 1.5 } : {}),
    ignoreDefaultArgs: ["--disable-component-update", "--disable-background-networking", "--disable-field-trial-config", "--disable-features", "--enable-automation", "--no-sandbox"],
    args: [
      "--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,DestroyProfileOnBrowserClose,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,AvoidCorsURLLoaderRestartOnRedirect,TcpPortRandomizationWin,CalculateNativeWinOcclusion",
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
      offscreen ? "--window-position=-2400,0" : "--window-position=0,0",
      "--window-size=1920,1080",
      ...(offscreen ? [] : ["--start-maximized"]),
      "--hide-crash-restore-bubble",
      "--no-default-browser-check",
      ...(devtools ? ["--auto-open-devtools-for-tabs"] : []),
    ],
  });
}

export function startCapture(name) {
  const file = path.join(RAW, `${name}.mkv`);
  const ff = spawn(FF, ["-y", "-hide_banner", "-loglevel", "error", "-f", "gdigrab", "-framerate", "30", "-draw_mouse", "0", "-i", "desktop",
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

/**
 * Page-only capture through the Chrome DevTools Protocol screencast (JPEG frames with timestamps), so other
 * windows on the desktop can never appear in the footage. Frames are assembled into a 30 fps video on stop.
 */
export async function startScreencast(page, name) {
  const { spawnSync } = await import("node:child_process");
  const { mkdirSync: mk, writeFileSync: wf, rmSync } = await import("node:fs");
  const dir = path.join(RAW, `${name}-frames`);
  rmSync(dir, { recursive: true, force: true });
  mk(dir, { recursive: true });
  // Full screenshots in a loop (each frame is one complete render; the CDP screencast tore on off-screen windows).
  const frames = [];
  const t0 = Date.now();
  let running = true;
  const loop = (async () => {
    while (running) {
      try {
        const buf = await page.screenshot({ type: "jpeg", quality: 90, timeout: 5000 });
        const i = frames.length;
        wf(path.join(dir, `${String(i).padStart(6, "0")}.jpg`), buf);
        frames.push({ i, wall: Date.now() });
      } catch { await new Promise((r) => setTimeout(r, 50)); }
    }
  })();
  const events = [];
  const mark = (label, extra = {}) => {
    const e = { t: +((Date.now() - t0) / 1000).toFixed(2), label, ...extra };
    events.push(e);
    console.log(new Date().toISOString().slice(11, 19), name, e);
  };
  const stop = async () => {
    mark("stop");
    const tEnd = Date.now();
    running = false;
    await loop;
    // concat list with real durations, so the video runs in real time
    const lines = [];
    for (let k = 0; k < frames.length; k++) {
      const from = k === 0 ? t0 : frames[k].wall;
      const to = k + 1 < frames.length ? frames[k + 1].wall : tEnd;
      lines.push(`file '${String(k).padStart(6, "0")}.jpg'`, `duration ${((to - from) / 1000).toFixed(3)}`);
    }
    lines.push(`file '${String(frames.length - 1).padStart(6, "0")}.jpg'`);
    wf(path.join(dir, "list.txt"), lines.join("\n"));
    const file = path.join(RAW, `${name}.mkv`);
    const r = spawnSync(FF, ["-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(dir, "list.txt"),
      "-vf", "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:white,fps=30", "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", file]);
    if (r.status !== 0) console.log("assemble failed", String(r.stderr));
    wf(path.join(RAW, `${name}.events.json`), JSON.stringify({ name, file, frames: frames.length, events }, null, 2));
  };
  return { mark, stop };
}
