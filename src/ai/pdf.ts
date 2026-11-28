/**
 * LOCAL PDF reading with pdf.js (pdfjs-dist 6, Apache-2.0); worker self-hosted under /pdfjs. Nothing leaves the device.
 * Text PDFs: text is extracted page by page. Scanned pages (little or no text layer) are rendered to PNG so they can
 * go through the image path (local OCR, on-device model, or cloud with consent).
 */
export interface PdfPage {
  page: number;
  text: string;
  /** Rendered image of a page that has no usable text layer. */
  image: Blob | null;
}

const MIN_TEXT_CHARS = 25;
const MAX_PAGES = 20;

export async function readPdf(file: Blob): Promise<{ pages: PdfPage[]; totalPages: number; truncated: boolean }> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data, useSystemFonts: true });
  const doc = await task.promise;
  const pages: PdfPage[] = [];
  const n = Math.min(doc.numPages, MAX_PAGES);
  for (let i = 1; i <= n; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    let text = "";
    for (const item of content.items) {
      if (!("str" in item)) continue;
      text += item.str;
      text += item.hasEOL ? "\n" : " ";
    }
    text = text.replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").trim();
    let image: Blob | null = null;
    if (text.replace(/\s/g, "").length < MIN_TEXT_CHARS) {
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      image = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
    }
    pages.push({ page: i, text, image });
  }
  const totalPages = doc.numPages;
  await task.destroy();
  return { pages, totalPages, truncated: totalPages > MAX_PAGES };
}
