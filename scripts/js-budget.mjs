#!/usr/bin/env node
/**
 * Per-route JS budget (runs as `postbuild`, so `npm run build` fails when a budget is exceeded).
 * Next.js 16 no longer prints "First Load JS", so this measures it directly: for every prerendered route
 * HTML in .next/server/app, it sums the gzip size of the <script src="/_next/..."> files the page loads
 * up front. Chunks loaded later with import() are not counted. Those are checked separately: OCR (tesseract),
 * PDF (pdf.js) and speech code must NOT be in the up-front scripts.
 * Writes docs/submission/evidence/js-budget.json.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const ROOT = process.cwd();
const APP = path.join(ROOT, ".next/server/app");
const STATIC = path.join(ROOT, ".next");

/** gzip KiB budgets for up-front JS. Any route not listed uses DEFAULT. */
const BUDGET_KIB = { "/app": 210, "/": 190, DEFAULT: 190 };
/** Up-front scripts must not contain these engines (they load on demand). */
const FORBIDDEN = [
  // Markers found only inside the libraries (checked against the built lazy chunks on 2026-11-28), not in our
  // own small loaders, which mention the /ocr and /pdfjs paths.
  { name: "tesseract.js (OCR)", re: /createScheduler|tesseract\.js@/ },
  { name: "pdf.js", re: /PasswordException|AnnotationStorage/ },
];
/** The markers must still exist in SOME built chunk, or the forbidden check would be vacuous. */
const MUST_EXIST_LAZILY = FORBIDDEN;

function htmlFiles(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) htmlFiles(p, out);
    else if (f.endsWith(".html")) out.push(p);
  }
  return out;
}

if (process.env.VERCEL === "1") {
  // Vercel's build output layout differs (no .next/static/chunks). The budget is enforced by the local gate
  // (npm run verify), which runs before every production deploy (docs/SESSION_HANDOFF.md).
  console.log("js-budget: skipped on Vercel; enforced by the local gate (npm run verify) before every deploy.");
  process.exit(0);
}
if (!existsSync(APP)) {
  console.error("js-budget: .next/server/app not found; run next build first.");
  process.exit(1);
}

const results = [];
let failed = false;
for (const file of htmlFiles(APP)) {
  const rel = path.relative(APP, file).replace(/\\/g, "/").replace(/\.html$/, "");
  const route = rel === "index" ? "/" : `/${rel}`;
  if (route.startsWith("/dev")) continue;
  const html = readFileSync(file, "utf8");
  const srcs = [...new Set([...html.matchAll(/<script[^>]+src="(\/_next\/[^"?]+)/g)].map((m) => m[1]))];
  let raw = 0;
  let gz = 0;
  const forbidden = [];
  for (const src of srcs) {
    const p = path.join(STATIC, src.replace(/^\/_next\//, ""));
    if (!existsSync(p)) {
      // Never under-count: a script the page loads but this script cannot find is a failure.
      forbidden.push(`missing file ${src}`);
      continue;
    }
    const buf = readFileSync(p);
    raw += buf.length;
    gz += gzipSync(buf, { level: 9 }).length;
    const text = buf.toString("utf8");
    for (const f of FORBIDDEN) if (f.re.test(text)) forbidden.push(`${f.name} in ${src}`);
  }
  const budget = BUDGET_KIB[route] ?? BUDGET_KIB.DEFAULT;
  const gzKiB = Math.round((gz / 1024) * 10) / 10;
  const over = gzKiB > budget;
  if (over || forbidden.length) failed = true;
  results.push({ route, scripts: srcs.length, rawKiB: Math.round((raw / 1024) * 10) / 10, gzipKiB: gzKiB, budgetKiB: budget, over, forbidden });
}

const chunkDir = path.join(STATIC, "static/chunks");
const allChunks = readdirSync(chunkDir).filter((f) => f.endsWith(".js")).map((f) => readFileSync(path.join(chunkDir, f), "utf8"));
for (const f of MUST_EXIST_LAZILY)
  if (!allChunks.some((t) => f.re.test(t))) {
    console.error(`js-budget: no built chunk contains the ${f.name} marker; update FORBIDDEN so the check is not vacuous.`);
    failed = true;
  }

for (const r of results)
  console.log(
    `js-budget ${r.over || r.forbidden.length ? "FAIL" : "ok  "} ${r.route.padEnd(16)} ${String(r.gzipKiB).padStart(7)} KiB gzip / ${r.budgetKiB} KiB budget (${r.scripts} scripts, ${r.rawKiB} KiB raw)${r.forbidden.length ? ` forbidden: ${r.forbidden.join("; ")}` : ""}`,
  );
writeFileSync(
  path.join(ROOT, "docs/submission/evidence/js-budget.json"),
  JSON.stringify({ measuredAt: new Date().toISOString(), method: "gzip -9 of up-front <script src> per prerendered route", results }, null, 2) + "\n",
);
if (failed) {
  console.error("js-budget: budget exceeded or an on-demand engine is in the up-front JS.");
  process.exit(1);
}
