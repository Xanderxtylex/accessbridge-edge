// S3: full-page screenshot of the LIVE landing page (1280 px wide at 1.5x = 1920 px), panned smoothly in the edit.
import { chromium } from "@playwright/test";
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
await p.goto("https://accessbridge-ai-rho.vercel.app/", { waitUntil: "networkidle" });
await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: "artifacts/video/raw/s3-landing-full.png", fullPage: true });
await p.screenshot({ path: "artifacts/video/raw/s10-landing-top.png" });
console.log(await p.evaluate(() => document.documentElement.scrollHeight));
await b.close();
