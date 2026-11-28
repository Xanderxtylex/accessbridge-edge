/**
 * LOCAL OCR (Tesseract.js 7, Apache-2.0), fully self-hosted under /ocr (scripts/copy-assets.mjs), so it runs on
 * this device with no network once the files are cached. No image or text leaves the device.
 * Accuracy is not checked by code: the UI says so and shows the text for the user to read or hear first.
 */
export interface OcrResult {
  text: string;
  /** Tesseract's mean confidence, 0-100. A hint, not a measure of correctness. */
  confidence: number;
  ms: number;
}

type Worker = import("tesseract.js").Worker;
let workerP: Promise<Worker> | null = null;

function getWorker(onProgress?: (p: number) => void): Promise<Worker> {
  if (!workerP) {
    workerP = (async () => {
      const { createWorker, OEM } = await import("tesseract.js");
      return createWorker("eng", OEM.LSTM_ONLY, {
        workerPath: "/ocr/worker.min.js",
        corePath: "/ocr/core",
        langPath: "/ocr/lang",
        gzip: true,
        workerBlobURL: false,
        logger: (m: { status: string; progress: number }) => {
          if (m.status === "recognizing text") onProgress?.(m.progress);
        },
      });
    })();
    workerP.catch(() => {
      workerP = null;
    });
  }
  return workerP;
}

/**
 * "Download offline reading": the user asks for the OCR and PDF engines to be fetched now, so they work with no
 * connection later. The service worker keeps every /ocr, /pdfjs and /_next/static file it serves (cache first).
 * Nothing is fetched before the user picks an image or PDF, or presses this. No image or text is processed.
 */
export async function downloadOfflineReading(): Promise<void> {
  await Promise.all([getWorker(), import("pdfjs-dist"), fetch("/pdfjs/pdf.worker.min.mjs").then((r) => r.blob())]);
}

/** Bytes one device downloads for offline reading (from the build manifest; null if unknown). Tiny request. */
export async function offlineReadingSize(): Promise<number | null> {
  try {
    const m = (await (await fetch("/ocr/manifest.json")).json()) as { totalBytes?: number };
    return typeof m.totalBytes === "number" ? m.totalBytes : null;
  } catch {
    return null;
  }
}

/** True when the English OCR data and the pdf.js worker are already in this browser's cache. */
export async function offlineReadingCached(): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  const [a, b] = await Promise.all([caches.match("/ocr/lang/eng.traineddata.gz"), caches.match("/pdfjs/pdf.worker.min.mjs")]);
  return !!a && !!b;
}

export async function recognise(image: Blob, onProgress?: (p: number) => void): Promise<OcrResult> {
  const started = performance.now();
  const worker = await getWorker(onProgress);
  const { data } = await worker.recognize(image);
  return { text: data.text.replace(/[ \t]+\n/g, "\n").trim(), confidence: Math.round(data.confidence), ms: Math.round(performance.now() - started) };
}
