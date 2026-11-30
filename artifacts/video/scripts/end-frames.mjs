// S10 end frame (live landing page screenshot + URL) and a test-only S9 placeholder.
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
const shot = "data:image/png;base64," + readFileSync("artifacts/video/raw/s10-landing-top.png").toString("base64");
const css = `@import url('https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:wght@400;700;800&display=block');
*{margin:0;box-sizing:border-box}body{width:1920px;height:1080px;overflow:hidden;font-family:'Atkinson Hyperlegible Next';position:relative;background:#fff}`;
const frames = {
  "s10-end": `<img src="${shot}" style="width:1920px;height:1080px;display:block"><div style="position:absolute;left:0;right:0;top:770px;text-align:center"><span style="background:#000;color:#fff;font-size:64px;font-weight:700;padding:18px 40px;border-radius:14px">accessbridge-ai-rho.vercel.app</span></div>`,
  "s9-placeholder": `<div style="display:flex;height:1080px;align-items:center;justify-content:center;font-size:60px;font-weight:700">TEST BUILD: S9 owner clip not recorded yet</div>`,
};
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
for (const [n, body] of Object.entries(frames)) {
  await p.setContent(`<!doctype html><html><head><style>${css}</style></head><body>${body}</body></html>`, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: `artifacts/video/work/${n}.png` });
}
await b.close();
