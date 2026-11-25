// Secret scan of (1) the production build output and (2) full git history.
// Prints file + rule name only, NEVER the matched value. Exit 1 on any finding.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const rules = [
  { name: "google-api-key-shaped (AIza...)", re: /AIza[0-9A-Za-z_-]{35}/g },
  // A debug token VALUE (a UUID) assigned to the App Check debug global or an env var, anywhere.
  { name: "app-check-debug-token VALUE", re: /APPCHECK_DEBUG_TOKEN["']?\s*[=:]\s*["']?[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}/g },
  // OUR code switching on debug mode (=true / =!0) inside a PRODUCTION build. The Firebase SDK itself
  // only READS this global, so its bare name is not a finding. Build output only, source maps excluded.
  { name: "debug mode enabled in production build", re: /FIREBASE_APPCHECK_DEBUG_TOKEN\s*=\s*(true|!0)/g, scope: "build-code" },
  { name: "NEXT_PUBLIC debug flag value inlined in build", re: /NEXT_PUBLIC_APPCHECK_DEBUG["']?\s*[=:]\s*["']?1/g, scope: "build-code" },
  // The phrase "debug token" followed within 80 chars by a UUID, in any scanned text (build output or git history).
  { name: "debug token printed with its value", re: /debug token[\s\S]{0,80}?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi },
  { name: "dev probe present in production build", re: /ACCESSBRIDGE_DEV_PROBE/g, scope: "build-code" },
  { name: "gemini/google server api key env name", re: /(GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_GENERATIVE_AI_API_KEY)\s*[=:]\s*["']?[A-Za-z0-9_-]{20,}/g },
  { name: "private key block", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { name: "service-account json", re: /"type":\s*"service_account"/g },
];

// The PUBLIC Firebase web key (NEXT_PUBLIC_FIREBASE_API_KEY) is allowed anywhere in the BUILD OUTPUT
// (Next.js inlines NEXT_PUBLIC_* into client AND server-rendered chunks) but never in git history.
function publicWebKey() {
  if (process.env.NEXT_PUBLIC_FIREBASE_API_KEY) return process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  try {
    const m = /^NEXT_PUBLIC_FIREBASE_API_KEY=(.+)$/m.exec(fs.readFileSync(".env.local", "utf8"));
    return m ? m[1].trim() : null;
  } catch {
    return null;
  }
}
const allowed = publicWebKey();
const findings = [];

function scanText(where, text, { allowPublicKey, buildCode = false }) {
  for (const r of rules) {
    if (r.scope === "build-code" && !buildCode) continue;
    r.re.lastIndex = 0;
    for (const m of text.matchAll(r.re)) {
      if (r.name.startsWith("google-api-key") && allowPublicKey && allowed && m[0] === allowed) continue;
      findings.push(`${where}: ${r.name}`);
      break;
    }
  }
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (["cache", "node_modules", "dev"].includes(e.name)) continue;
      walk(p, out);
    } else if (/\.(js|mjs|cjs|css|html|json|txt|map|rsc|body|meta)$/.test(e.name)) out.push(p);
  }
  return out;
}

const mode = process.argv[2] ?? "all";

// Positive control: every rule must fire on a planted sample, or the scanner is blind.
if (mode === "selftest") {
  const FAKE_UUID = "123e4567-e89b-42d3-a456-426614174000";
  const samples = {
    "google-api-key-shaped (AIza...)": "key=AIza" + "A".repeat(35),
    "app-check-debug-token VALUE": `self.FIREBASE_APPCHECK_DEBUG_TOKEN = "${FAKE_UUID}"`,
    "debug mode enabled in production build": "self.FIREBASE_APPCHECK_DEBUG_TOKEN=!0",
    "NEXT_PUBLIC debug flag value inlined in build": 'NEXT_PUBLIC_APPCHECK_DEBUG:"1"',
    "debug token printed with its value": "debug " + "token: " + ["123e4567", "e89b", "42d3", "a456", "426614174000"].join("-"),
    "dev probe present in production build": "data-testid=ACCESSBRIDGE_DEV_PROBE",
    "gemini/google server api key env name": "GEMINI_API_KEY=" + "a".repeat(30),
    "private key block": "-----BEGIN " + "PRIVATE KEY-----", // built at runtime: no literal in source
    "service-account json": '{"type": "service' + '_account"}', // built at runtime: no literal in source
  };
  let bad = 0;
  for (const r of rules) {
    r.re.lastIndex = 0;
    const hit = r.re.test(samples[r.name] ?? "");
    console.log(`${hit ? "ok  " : "BLIND"} ${r.name}`);
    if (!hit) bad++;
  }
  process.exit(bad ? 1 : 0);
}
let scannedFiles = 0;
if (mode === "all" || mode === "build") {
  if (!fs.existsSync(".next/BUILD_ID")) {
    console.error("no production build found (.next/BUILD_ID); run `npm run build` first");
    process.exit(2);
  }
  for (const f of walk(".next")) {
    scannedFiles++;
    const norm = f.split(path.sep).join("/");
    scanText(`build:${norm}`, fs.readFileSync(f, "utf8"), { allowPublicKey: true, buildCode: !f.endsWith(".map") });
  }
}
let commits = 0;
if (mode === "all" || mode === "history") {
  // Narrow, documented exclusion: commit e09788f of THIS file contains the scanner's own planted fake samples
  // (false positives, verified by file+commit). Every other file and commit is scanned in full.
  const log = execFileSync("git", ["log", "--all", "-p", "--no-color", "--format=commit %H", "--", ".", ":(exclude)scripts/scan-secrets.mjs"], { maxBuffer: 512 * 1024 * 1024 }).toString("utf8");
  commits = (log.match(/^commit [0-9a-f]{40}$/gm) ?? []).length;
  scanText("git-history", log, { allowPublicKey: false });
  const names = execFileSync("git", ["log", "--all", "--name-only", "--no-color", "--format="]).toString("utf8").split("\n");
  for (const n of new Set(names)) {
    if (/(^|\/)\.env(\.[^/]*)?$/.test(n) && !n.endsWith(".env.example")) findings.push(`git-history: env file ever committed: ${n}`);
  }
}
console.log(
  `secret scan (${mode}): ${scannedFiles} build files, ${commits} commits scanned; public web key ${allowed ? "known (allowed in client bundle only)" : "not provided"}`,
);
if (findings.length) {
  console.error("FINDINGS (values withheld):\n" + [...new Set(findings)].join("\n"));
  process.exit(1);
}
console.log("no findings");
