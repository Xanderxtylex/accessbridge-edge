// Copies self-hosted offline engines into public/ (git-ignored, regenerated on every build):
//   public/ocr/   Tesseract.js worker, core (WASM) and English data  -> OCR works with no connection
//   public/pdfjs/ pdf.js worker                                       -> PDF text extraction works offline
import { cpSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "..");
const pub = (...p) => path.join(root, "public", ...p);
const pkgDir = (name, from = root) => path.dirname(require.resolve(`${name}/package.json`, { paths: [from] }));

rmSync(pub("ocr"), { recursive: true, force: true });
rmSync(pub("pdfjs"), { recursive: true, force: true });
mkdirSync(pub("ocr", "core"), { recursive: true });
mkdirSync(pub("ocr", "lang"), { recursive: true });
mkdirSync(pub("pdfjs"), { recursive: true });

const tess = pkgDir("tesseract.js");
cpSync(path.join(tess, "dist", "worker.min.js"), pub("ocr", "worker.min.js"));
const core = pkgDir("tesseract.js-core", tess);
// Only the LSTM-only builds (src/ai/ocr.ts uses OEM.LSTM_ONLY), and only the .wasm.js files: they embed the WASM, so
// the separate .wasm files are never fetched. The worker picks ONE of the three by CPU features (relaxed SIMD, SIMD, none).
for (const f of readdirSync(core).filter((f) => /^tesseract-core(-simd|-relaxedsimd)?-lstm\.wasm\.js$/.test(f))) cpSync(path.join(core, f), pub("ocr", "core", f));
cpSync(path.join(pkgDir("@tesseract.js-data/eng"), "4.0.0_best_int", "eng.traineddata.gz"), pub("ocr", "lang", "eng.traineddata.gz"));
cpSync(path.join(pkgDir("pdfjs-dist"), "build", "pdf.worker.min.mjs"), pub("pdfjs", "pdf.worker.min.mjs"));

// Sizes for the "Download offline reading" action. One device downloads the worker, ONE core (the largest is
// counted), the English data and the pdf.js worker. The page's own JS chunks for tesseract.js and pdf.js are not
// counted here; their measured transfer is recorded by the e2e test (docs/submission/evidence).
const size = (...p) => statSync(pub(...p)).size;
const cores = readdirSync(pub("ocr", "core")).map((f) => size("ocr", "core", f));
const files = { worker: size("ocr", "worker.min.js"), coreMax: Math.max(...cores), lang: size("ocr", "lang", "eng.traineddata.gz"), pdfWorker: size("pdfjs", "pdf.worker.min.mjs") };
const totalBytes = Object.values(files).reduce((a, b) => a + b, 0);
writeFileSync(pub("ocr", "manifest.json"), JSON.stringify({ files, totalBytes }) + "\n");
console.log("copied offline OCR and PDF assets into public/ocr and public/pdfjs");
