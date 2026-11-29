// Builds artifacts/ui-audit/<phase>/strings.csv from strings-<phase>.json, flagging developer language.
import { readFileSync, writeFileSync } from "node:fs";
const phase = process.argv[2] ?? "before";
const dir = `artifacts/ui-audit/${phase}`;
const j = JSON.parse(readFileSync(`${dir}/strings-${phase}.json`, "utf8"));
const RULES = [
  ["id/code", /\b(id|code|status=|[A-Z]{3,}_[A-Z_]+)\b/],
  ["sdk/vendor", /\b(sdk|firebase|ai logic|gemini|vertex|app check|recaptcha|inferenceSource)\b/i],
  ["inference", /\binferen/i],
  ["chunk/part", /\b(chunk|chunks|parts?)\b/i],
  ["span", /\bspan\b/i],
  ["policy/version", /\b(policy|verify-\d|v\d+\.\d)/i],
  ["tier", /\b(tier|①|②|③)/i],
  ["schema", /\bschema\b/i],
  ["raw ms", /\d[\d,]*\s?ms\b/],
  ["snake_case", /\b[a-z]+_[a-z_]+\b/],
];
const rows = [["state", "string", "flags"]];
const counts = {};
let flagged = 0;
const all = new Set();
for (const [state, list] of Object.entries(j)) {
  for (const s of list) {
    all.add(s);
    const flags = RULES.filter(([, re]) => re.test(s)).map(([n]) => n);
    if (flags.length) flagged++;
    for (const f of flags) counts[f] = (counts[f] ?? 0) + 1;
    rows.push([state, s, flags.join("|")]);
  }
}
const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
writeFileSync(`${dir}/strings.csv`, csv + "\n");
console.log(JSON.stringify({ rows: rows.length - 1, distinct: all.size, flaggedRows: flagged, byRule: counts }));
