// Side-by-side before/after images: artifacts/ui-audit/compare/<state>__<width>.png (labelled, top 2,400 px of each).
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const BASE = "artifacts/ui-audit";
const STATES = process.argv.slice(2);
const [FROM, TO] = (process.env.COMPARE ?? "before,after").split(",");
const out = path.join(BASE, process.env.COMPARE ? `compare-${FROM}-${TO}` : "compare");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const s of STATES) {
  const width = Number(s.split("__").pop());
  const img = (phase) => `data:image/png;base64,${readFileSync(path.join(BASE, phase, `${s}.png`)).toString("base64")}`;
  const before = s.startsWith("landing") && FROM === "before" ? null : img(FROM);
  const col = (label, src) =>
    `<figure style="margin:0;width:${width}px"><figcaption style="font:700 20px system-ui;padding:8px 0">${label}</figcaption>` +
    (src ? `<div style="height:2400px;overflow:hidden;border:1px solid #999"><img src="${src}" style="width:${width}px;display:block"></div>` : `<div style="height:2400px;border:1px dashed #999;font:16px system-ui;padding:16px">No separate landing page before.</div>`) +
    `</figure>`;
  await page.setViewportSize({ width: width * 2 + 72, height: 2460 });
  await page.setContent(`<body style="margin:0;padding:16px;display:flex;gap:40px;background:#fff">${col(`Before (${FROM})`, before)}${col(`After (${TO})`, img(TO))}</body>`);
  await page.screenshot({ path: path.join(out, `${s}.png`) });
  console.log("wrote", s);
}
await browser.close();
