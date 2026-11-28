// Copies self-hosted offline engines into public/ (git-ignored, regenerated on every build):
//   public/ocr/   Tesseract.js worker, core (WASM) and English data  -> OCR works with no connection
//   public/pdfjs/ pdf.js worker                                       -> PDF text extraction works offline
import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";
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
for (const f of readdirSync(core).filter((f) => /^tesseract-core.*\.wasm(\.js)?$/.test(f))) cpSync(path.join(core, f), pub("ocr", "core", f));
cpSync(path.join(pkgDir("@tesseract.js-data/eng"), "4.0.0_best_int", "eng.traineddata.gz"), pub("ocr", "lang", "eng.traineddata.gz"));
cpSync(path.join(pkgDir("pdfjs-dist"), "build", "pdf.worker.min.mjs"), pub("pdfjs", "pdf.worker.min.mjs"));
console.log("copied offline OCR and PDF assets into public/ocr and public/pdfjs");
