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

/** Fetch the OCR engine ahead of time so it is cached for offline use (no image is processed). */
export function preloadOcr(): void {
  void getWorker().catch(() => {});
}

export async function recognise(image: Blob, onProgress?: (p: number) => void): Promise<OcrResult> {
  const started = performance.now();
  const worker = await getWorker(onProgress);
  const { data } = await worker.recognize(image);
  return { text: data.text.replace(/[ \t]+\n/g, "\n").trim(), confidence: Math.round(data.confidence), ms: Math.round(performance.now() - started) };
}
