# Performance budget (item 22): measured numbers only

Measured Sat 28 Nov 2026, 22:20–22:45 WAT, on one Windows PC. These are local production builds (`next build` → `next start`), not yet the deployed alias; the deployed run is added after the next deploy.

## 1. JS budget per route: enforced
- **How:** `scripts/js-budget.mjs` runs as `postbuild`, so **`npm run build` fails when a budget is exceeded.**
  - Next.js 16 no longer reports "First Load JS", so the script measures it directly. For each prerendered route it sums the gzip -9 size of the `<script src>` files the HTML loads up front.
  - It also fails the build if the tesseract.js (OCR) or pdf.js library code is in those up-front scripts. It checks that the markers still exist in some built chunk, so the check cannot pass vacuously.
- **Proof that it fails:** its first run failed the build. That failure came from a marker that also matched our own small loader. The markers were narrowed and checked against the real library chunks.
- **Results:** `js-budget.json`.

| Route | Up-front JS before lazy loading | After | Budget |
|---|---|---|---|
| `/` | 234.5 KiB gzip (771.6 KiB raw) | **189.1 KiB gzip** (614.9 KiB raw) | 210 KiB |
| `/_not-found`, `/_global-error` | 170.1 KiB | 170.1 KiB | 190 KiB |

**What moved out of the first screen:** the verifier, zod and the workflow, plus the result and Basic-mode views. They load when the user first analyses a notice. The zod-free prompt and JSON-schema constants were split into `src/core/json-schema.ts` and `src/core/sentence-prompt.ts`.

## 2. Lighthouse mobile
- **Setup:** Lighthouse 12 with its default mobile profile: simulated slow 4G (150 ms RTT, about 1.6 Mbps) and 4× CPU slowdown. Headless Chrome 157, local production server. Three runs per build.
- **Reports:** `lighthouse/*.report.json`.

| Build | Performance | Accessibility | Best practices | FCP | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|
| Baseline (before lazy loading) | 79 | 100 | 100 | 0.9 s | 3.4 s | 500 ms | 0 |
| **Lazy loading, current**, run 1 / 2 / 3 | **85 / 81 / 81** | 100 | 100 | 0.8 s | 3.1 s | 370 / 490 / 530 ms | 0 |
| Same build with `font-display: optional` (experiment, reverted) | 83 / 89 / 90 | 100 | 100 | 0.8 s | 3.1 s | 420 / 260 / 250 ms | 0 |

- **Target 90+: not met** by the current build (median 81).
- **Font experiment:** changing the font display did not change LCP (3.1 s either way). It was reverted to keep Atkinson Hyperlegible, which was chosen for low-vision legibility. The score differences between those runs are TBT noise.
- **What remains:**
  - About 280 ms of hydration in react-dom, rendering the single large app component.
  - An LCP render delay on the header paragraph.
- **Next steps, not done:** split the app component so the first screen hydrates less, and check the LCP render delay on the deployed alias.
- **Discarded runs:** one set of three runs was thrown away. A stale server process answered with HTTP 500 for the new chunks, which made those results invalid.

### Deployed alias (`dpl_2HHiyAdKoPxoy975C9mnTKRB48Bn`, Sun 29 Nov 03:50 WAT, same Lighthouse profile)

| Run | Performance | Accessibility | Best practices | FCP | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|
| 1 | 85 | 100 | 100 | 1.9 s | 3.0 s | 320 ms | 0 |
| 2 | 82 | 100 | 100 | 2.2 s | 2.6 s | 490 ms | 0 |
| 3 | 80 | 100 | 100 | 2.1 s | 2.5 s | 550 ms | 0 |

Target 90 not met on the alias either (80–85).

## 3. OCR, PDF and speech load only when used
- **Removed:** the page used to call `preloadOcr()` on every production load. That call is gone.
- **When the engines load now:**
  - tesseract.js and pdf.js are lazy chunks.
  - Their workers, core and language data load only when the user picks an image or PDF, or presses **"Download offline reading (8.2 MB)"**.
  - Speech uses the browser's `speechSynthesis` API, with no library.
- **Test:** e2e `offline.spec.ts`, "OCR and PDF engines are not fetched until the user asks". It found 0 `/ocr` or `/pdfjs` requests after load and after opening the Image tab, on both the desktop and Pixel 7 projects.
- **The "46 MB" was the folder size, not what a device downloads:**
  - That folder held 12 core files. The worker uses one LSTM `.wasm.js` core chosen by CPU features, and the `.wasm.js` files embed their WASM.
  - The build now ships only the 3 LSTM `.wasm.js` cores: `public/ocr` went from 47.8 MB to 14.8 MB.
- **Measured download** for one device: **8,241,862 bytes** (worker 111,307, one core 3,905,767, English data 2,952,873, pdf.js worker 1,271,915). The button label is built from the build manifest and matches this (`offline-reading-download.json`).
  - The lazy JS chunks of the two libraries come on top: about 0.5 MB raw, mostly pdf.js (470 KB raw). They are not in the label.
- **Caching:** the service worker caches every `/ocr`, `/pdfjs` and `/_next/static` file it serves (cache first, cache version `ab-edge-v2`). After first use or the explicit download, offline reading works with no connection.
  - The e2e test "offline basic mode on an image" failed before this change and now **passes on desktop and mobile**.

## 4. Offline basic mode on a throttled low-end mobile profile
- **Test:** e2e "low-end mobile (360x640, 4x CPU throttle)", run on 28 Nov at 21:25 UTC. Result file: `lowend-offline-basic.json`.
- **Setup:** viewport 360×640, CPU throttled 4× with CDP `Emulation.setCPUThrottlingRate`, network offline, no on-device model.

| Measure | Result |
|---|---|
| App shell reload, offline | 1,435 ms |
| Local OCR of the sample flyer | 2,552 ms |
| Image picked → Basic-mode facts shown | 2,963 ms |
| Cloud requests | 0 |

- **Limits:** this is a desktop CPU with 4× throttling, not a real low-end phone. The real-device numbers on the Vivo Y17S belong to Phase 6.
