// S1/S2 illustration frames (1920x1080). Generic chat-style frame, no messaging-app branding.
// The flyer is the synthetic sample in public/samples. Usage: node artifacts/video/scripts/illustrations.mjs
import { readFileSync, mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const flyer = "data:image/png;base64," + readFileSync("public/samples/lagoon-city-registration-flyer.png").toString("base64");
mkdirSync("artifacts/video/work", { recursive: true });

const css = `
@import url('https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:wght@400;700;800&display=block');
*{box-sizing:border-box;margin:0}
body{width:1920px;height:1080px;background:#eceff1;font-family:'Atkinson Hyperlegible Next',sans-serif;overflow:hidden;position:relative}
.label{position:absolute;top:36px;right:44px;background:#000;color:#fff;font-size:30px;font-weight:700;padding:10px 22px;border-radius:10px}
.phone{position:absolute;top:60px;width:760px;height:960px;background:#f7f7f5;border-radius:36px;border:3px solid #c9cdd0;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,.12)}
.bar{height:96px;background:#3d4a55;color:#fff;display:flex;align-items:center;gap:20px;padding:0 30px;font-size:32px;font-weight:700}
.av{width:56px;height:56px;border-radius:50%;background:#8fa3b0}
.bar small{display:block;font-size:22px;font-weight:400;opacity:.85}
.msgs{padding:34px 30px}
.bubble{background:#fff;border-radius:18px;padding:12px;width:640px;box-shadow:0 1px 2px rgba(0,0,0,.15)}
.bubble img{width:100%;display:block;border-radius:10px}
.meta{font-size:22px;color:#555;margin:10px 6px 0}
.from{font-size:24px;font-weight:700;color:#3d4a55;margin:2px 6px 10px}
.sr{position:absolute;left:0;right:0;bottom:190px;text-align:center}
.sr span{display:inline-block;background:#000;color:#fff;font-size:54px;font-weight:700;padding:22px 44px;border-radius:14px}
.summary{position:absolute;top:220px;left:1010px;width:780px;background:#fff;border-radius:24px;padding:40px 44px;box-shadow:0 10px 40px rgba(0,0,0,.12)}
.summary h2{font-size:38px;font-weight:800;margin-bottom:22px}
.summary p{font-size:32px;line-height:1.45;filter:blur(7px);color:#222}
.summary .q{filter:none;margin-top:28px;font-size:34px;font-weight:700}
`;

const phone = (left) => `<div class="phone" style="left:${left}px"><div class="bar"><div class="av"></div><div>Class group<small>48 members</small></div></div>
<div class="msgs"><div class="bubble"><div class="from">Course rep</div><img src="${flyer}" alt=""><div class="meta">Forwarded · 09:14</div></div></div></div>`;

const frames = {
  s1: `${phone(580)}<div class="label">Illustration</div><div class="sr"><span>Screen reader: “Image.”</span></div>`,
  s2a: `${phone(130)}<div class="label">Illustration</div>`,
  s2b: `${phone(130)}<div class="label">Illustration</div><div class="summary"><h2>AI summary</h2><p>Students should register on the portal soon and pay the required fees at the bursary. Upload your documents and contact the registry with any questions.</p><p class="q">Did it drop a fee? Is the deadline right?</p></div>`,
};

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
for (const [name, body] of Object.entries(frames)) {
  await p.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${body}</body></html>`, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: `artifacts/video/work/${name}.png` });
  console.log(name);
}
await b.close();
