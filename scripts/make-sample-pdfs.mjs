// SYNTHETIC PDF fixtures (fictional institutions), generated with Playwright's page.pdf():
//   public/samples/northgate-council-notice.pdf  text PDF (UK, £, day-first dates)
//   public/samples/lagoon-city-scanned.pdf       image-only PDF (the registration flyer as a picture) -> OCR path
import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const out = path.resolve(import.meta.dirname, "..", "public", "samples");
const browser = await chromium.launch();
const page = await browser.newPage();

await page.setContent(`<!doctype html><html><body style="font-family:Arial;font-size:15pt;margin:40px">
<h1>NORTHGATE BOROUGH COUNCIL</h1><h2>Housing Office: tenancy renewal</h2>
<p>Tenants must return the signed renewal form to the Housing Office by 03/12/2026.</p>
<p>The office is closed on 25/12/2026.</p>
<p>A renewal fee of £35 is payable by bank transfer.</p>
<p>Tenants aged 65 or over are exempt from the renewal fee.</p>
<p>Questions: housing@northgate.example</p>
<p style="border:2px dashed #555;padding:8px">SYNTHETIC SAMPLE for AccessBridge Edge testing. Fictional council; not a real notice.</p>
</body></html>`);
await page.pdf({ path: path.join(out, "northgate-council-notice.pdf"), format: "A4" });

const png = readFileSync(path.join(out, "lagoon-city-registration-flyer.png")).toString("base64");
await page.setContent(`<!doctype html><html><body style="margin:20px"><img style="width:100%" src="data:image/png;base64,${png}"></body></html>`);
await page.pdf({ path: path.join(out, "lagoon-city-scanned.pdf"), format: "A4" });

await browser.close();
console.log("wrote northgate-council-notice.pdf, lagoon-city-scanned.pdf");
