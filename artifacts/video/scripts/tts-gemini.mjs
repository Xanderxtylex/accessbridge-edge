// Gemini text-to-speech for each scene. Reads GEMINI_API_KEY from .env.local and never prints it.
// Model and voice names were checked in the official docs on 30 Nov 2026 (aistudio.google.com/docs/speech-generation).
// Usage: node artifacts/video/scripts/tts-gemini.mjs [voice] [scene...]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { VO } from "./vo-lines.mjs";

const env = readFileSync(".env.local", "utf8").split(/\r?\n/).find((l) => l.startsWith("GEMINI_API_KEY="));
const KEY = env?.slice(env.indexOf("=") + 1).replace(/^["']|["']$/g, "").trim();
if (!KEY) throw new Error("GEMINI_API_KEY missing from .env.local");
const MODEL = process.env.TTS_MODEL ?? "gemini-3.8-flash-tts";
const voice = process.argv[2] ?? "Sulafat";
const scenes = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(VO);
const STYLE = "A calm, warm, natural narrator for a short product film. Unhurried, clear and sincere. Not salesy.";
const out = `artifacts/video/raw/vo-gemini-${voice}`;
mkdirSync(out, { recursive: true });

async function speak(text) {
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": KEY },
    body: JSON.stringify({
      model: MODEL,
      input: [{ type: "user_input", content: [{ type: "text", text, annotations: [{ type: "speech_metadata", style: STYLE }] }] }],
      response_format: { type: "audio", mime_type: "audio/wav" },
      generation_config: { speech_config: [{ voice }] },
    }),
  });
  const type = res.headers.get("content-type") ?? "";
  if (res.status === 429) {
    console.log("rate limited, waiting 35 s");
    await new Promise((r) => setTimeout(r, 35_000));
    return speak(text);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 400)}`);
  if (type.startsWith("audio/")) return Buffer.from(await res.arrayBuffer());
  // JSON envelope: find the first base64 audio payload.
  const j = await res.json();
  const find = (o) => {
    if (!o || typeof o !== "object") return null;
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === "string" && (k === "data" || k === "audio") && v.length > 1000) return v;
      const r = find(v);
      if (r) return r;
    }
    return null;
  };
  const b64 = find(j);
  if (!b64) throw new Error(`No audio in response: ${JSON.stringify(j).slice(0, 400)}`);
  return Buffer.from(b64, "base64");
}

for (const s of scenes) {
  const buf = await speak(VO[s]);
  const isWav = buf.subarray(0, 4).toString() === "RIFF";
  writeFileSync(`${out}/${s}.${isWav ? "wav" : "pcm"}`, buf);
  console.log(s, isWav ? "wav" : "pcm", buf.length);
}
