#!/usr/bin/env node
/**
 * Static UI guard: no literal colours or sizes outside src/app/tokens.css.
 *   node scripts/ui-guards.mjs           -> checks src/app (fails with a list)
 *   node scripts/ui-guards.mjs selftest  -> proves the guard catches injected violations
 * Allowed: tokens.css; manifest.ts and the viewport themeColor (browser metadata, not styling); 0; percentages;
 * unitless numbers; media-query breakpoints (CSS has no variables there); the hairline in var() fallbacks.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "src", "app");
const SKIP_FILES = new Set(["tokens.css", "manifest.ts", "copy.ts"]);
const RULES = [
  { name: "hex colour", re: /#[0-9a-fA-F]{3,8}\b/ },
  { name: "rgb()/hsl() colour", re: /\b(rgba?|hsla?)\(/ },
  { name: "literal px/rem/em size", re: /(?<![\w-])\d*\.?\d+(px|rem|em)\b/ },
];

export function scan(text, file) {
  const out = [];
  const isCss = file.endsWith(".css");
  text.split("\n").forEach((line, i) => {
    const l = line.trim();
    if (!l || l.startsWith("//") || l.startsWith("*") || l.startsWith("/*")) return;
    if (isCss && l.startsWith("@media")) return;
    if (l.includes("themeColor")) return;
    // In TSX only style objects and className strings can carry sizes; ignore imports and plain text in copy.
    if (!isCss && !/style=|className=|: "/.test(l)) return;
    for (const r of RULES) {
      const m = r.re.exec(l);
      if (m && !(r.name === "literal px/rem/em size" && /^0(px|rem|em)$/.test(m[0]))) out.push(`${path.relative(process.cwd(), file)}:${i + 1} ${r.name}: ${m[0]}`);
    }
  });
  return out;
}

function files(dir, acc = []) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) {
      if (f === "dev") continue; // dev-only probes, absent from production builds
      files(p, acc);
    } else if (/\.(css|tsx|ts)$/.test(f) && !SKIP_FILES.has(f)) acc.push(p);
  }
  return acc;
}

if (process.argv[2] === "selftest") {
  const bad = [
    [".x { color: #ff0000; }", "x.css"],
    [".x { margin: 12px; }", "x.css"],
    ['<div style={{ padding: "1.5rem" }} />', "x.tsx"],
    [".x { background: rgb(1,2,3); }", "x.css"],
  ];
  const good = [
    [".x { margin: var(--s-4); }", "x.css"],
    ["@media (min-width: 640px) {", "x.css"],
    ['<div style={{ padding: "var(--s-4)" }} />', "x.tsx"],
  ];
  const missed = bad.filter(([t, f]) => scan(t, f).length === 0);
  const false_ = good.filter(([t, f]) => scan(t, f).length > 0);
  if (missed.length || false_.length) {
    console.error("ui-guards selftest FAILED", { missed, falsePositives: false_ });
    process.exit(1);
  }
  console.log(`ui-guards selftest ok: ${bad.length} injected violations caught, ${good.length} clean lines passed`);
  process.exit(0);
}

const problems = files(ROOT).flatMap((f) => scan(readFileSync(f, "utf8"), f));
if (problems.length) {
  console.error(`ui-guards: ${problems.length} literal colour/size value(s) outside tokens.css:\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("ui-guards ok: no literal colours or sizes outside src/app/tokens.css");
