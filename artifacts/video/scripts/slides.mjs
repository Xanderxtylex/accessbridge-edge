// Renders the two 1920x1080 video slides: white, black, Atkinson Hyperlegible Next.
// Usage: node artifacts/video/scripts/slides.mjs
import { chromium } from "@playwright/test";

const base = `
@import url('https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:wght@400;700;800&display=block');
*{box-sizing:border-box;margin:0}
body{width:1920px;height:1080px;background:#fff;color:#000;font-family:'Atkinson Hyperlegible Next',sans-serif;overflow:hidden}
`;

const arch = `<!doctype html><html><head><meta charset="utf-8"><style>${base}
.wrap{padding:80px 90px 0}
h1{font-size:64px;font-weight:800;letter-spacing:-0.5px;margin-bottom:70px}
.flow{display:grid;grid-template-columns:1fr 70px 1fr 70px 1.25fr 70px 1fr 70px 1fr;align-items:center}
.box{border:5px solid #000;border-radius:22px;padding:30px 24px;font-size:36px;line-height:1.2;font-weight:700;text-align:center;min-height:250px;display:flex;flex-direction:column;align-items:center;justify-content:center}
.box.ai{background:#000;color:#fff}
.box small{display:block;font-size:26px;font-weight:400;margin-top:12px}
.arrow{font-size:58px;text-align:center;font-weight:800}
.side{display:grid;grid-template-columns:1fr 70px 1fr 70px 1.25fr 70px 1fr 70px 1fr;margin-top:30px}
.drop{text-align:center;text-align:center;font-size:52px;font-weight:800;line-height:1}
.alt{border:5px dashed #000;border-radius:22px;padding:24px;font-size:32px;font-weight:700;text-align:center}
.row2{display:grid;grid-template-columns:1fr 70px 1fr 70px 1.25fr 70px 1fr 70px 1fr;margin-top:8px}
.cloud{grid-column:5}
.offline{grid-column:1 / span 3;margin-top:46px;text-align:left}
.offline span{font-weight:400;display:block;font-size:27px;margin-top:8px}
</style></head><body><div class="wrap">
<h1>How AccessBridge Edge reads a notice</h1>
<div class="flow">
  <div class="box">Notice<small>photo, PDF, text</small></div><div class="arrow">→</div>
  <div class="box">Code picks the sentences</div><div class="arrow">→</div>
  <div class="box ai">Gemini Nano on the device judges each one<small>via Firebase AI Logic</small></div><div class="arrow">→</div>
  <div class="box">Code checks every step</div><div class="arrow">→</div>
  <div class="box">Spoken checklist</div>
</div>
<div class="side"><div class="drop">↓</div><div></div><div></div><div></div><div class="drop">↕</div></div>
<div class="row2"><div class="alt" style="grid-column:1">Offline: basic reading<span style="display:block;font-weight:400;font-size:26px;margin-top:8px">Code lists every date, amount and link. No AI.</span></div><div></div><div></div><div></div><div class="alt cloud">Cloud only with your permission<span style="display:block;font-weight:400;font-size:26px;margin-top:8px">Gemini, protected by App Check</span></div></div>
</div></body></html>`;

const nums = `<!doctype html><html><head><meta charset="utf-8"><style>${base}
.wrap{padding:120px 140px}
h1{font-size:60px;font-weight:800;margin-bottom:70px}
ul{list-style:none;padding:0}
li{font-size:62px;font-weight:700;line-height:1.15;padding:22px 0;border-top:4px solid #000}
li:last-child{border-bottom:4px solid #000}
li span{font-weight:400}
.note{font-size:28px;margin-top:40px}
</style></head><body><div class="wrap">
<h1>Measured</h1>
<ul>
<li>20 of 20 steps found on the device <span>(was 4)</span></li>
<li>First step in about 16 seconds</li>
<li>0 cloud requests on the device</li>
<li>Works offline</li>
<li>268 unit · 83 end-to-end tests</li>
</ul>
<p class="note">One PC, Chrome 157, synthetic notices. No user study yet. Sources: docs/06-testing-and-evidence.md</p>
</div></body></html>`;

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
for (const [name, html] of [["architecture", arch], ["numbers", nums]]) {
  await p.setContent(html, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  const ok = await p.evaluate(() => document.fonts.check("700 40px 'Atkinson Hyperlegible Next'"));
  console.log(name, "font loaded:", ok);
  await p.screenshot({ path: `artifacts/video/${name}-1080p.png` });
}
await b.close();
