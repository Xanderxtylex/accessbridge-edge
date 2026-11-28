# Platform capabilities: verified facts (rule 5)

Each fact below gives its source and the date it was read. "Probed" means the app or a test checked it at runtime. **Unverified** means not confirmed yet; nothing in the product may depend on an unverified fact.

## Chrome built-in AI (Prompt API)
Source: developer.chrome.com/docs/ai/prompt-api, updated 2026-10-21, read 2026-11-28.
- **Availability:** available to web pages in Chrome stable from 148, with no flag.
- **Requirements:**
  - OS: Windows 10/11, macOS 13+, Linux, or ChromeOS on Chromebook Plus.
  - At least 22 GB free on the profile's volume. The model is removed if free space later drops below 10 GB.
  - A GPU with more than 4 GB VRAM, or a CPU with 16 GB RAM and 4 cores.
  - An unmetered connection for the first download.
- **Not supported:** Chrome on Android or iOS ("not yet supported").
- **Download:** needs a user interaction to start (`create()` with user activation).
- **Probed on this PC** (Windows 11, Chrome 157), with the dedicated test profile driven by Playwright:
  - `availability()` went `downloadable` → `downloading` → `available` after a real click on "Prepare on-device model".
  - The download took about 22 minutes on 2026-11-28.
  - Four Playwright default switches had to be removed for this to work. See `scripts/ondevice/profile.mjs`.

## Firebase AI Logic hybrid (web)
Sources:
- firebase.google.com/docs/ai-logic/hybrid-on-device-inference?platform=web, and the analyze-images, analyze-documents and analyze-audio pages. Read 2026-11-28; no last-updated date is shown on the pages.
- The installed SDK `firebase` 13.4.0 (`@firebase/ai`).

Facts:
- **On-device input:** text only, plus images in **JPEG and PNG only**. Images must be inline data.
  - Audio, video and PDF are **not** supported on-device.
  - The docs mention the flag `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` for image input. The app therefore **probes** image support with `LanguageModel.availability({expectedInputs:[text,image]})` and never assumes it.
- **On-device limits:**
  - single-turn only;
  - structured output (JSON schema) is supported;
  - maximum input is 9,216 tokens;
  - no tools.
- **`PREFER_*` versus `ONLY_ON_DEVICE`:** `PREFER_*` modes fall back to the cloud for unsupported inputs, and `ONLY_ON_DEVICE` throws. The SDK source adds two more behaviours, which `docs/03-security-and-privacy.md` §0 records:
  1. `PREFER_ON_DEVICE` falls back silently.
  2. With no `LanguageModel` global, even `ONLY_ON_DEVICE` requests go to the cloud.
- **Cloud inputs:**
  - PDF (`application/pdf`): up to 50 MB and 1,000 pages per file.
  - Audio: aac, flac, mp3, m4a, mpeg, mpga, mp4, opus, pcm, wav and webm. Ogg is not listed. One audio file per request.
  - Images: png, jpeg and webp.
  - The total inline request is limited to 20 MB, measured after base64 encoding.
- **Android and iOS hybrid:** not established from these pages; the platform parameters returned the web page. **Unverified**; to be researched in Phase 6.

## Local engines (offline)
- **Tesseract.js 7.0.0** (Apache-2.0) with tesseract.js-core 7.0.0 and English data (`@tesseract.js-data/eng` 1.0.0, MIT, `4.0.0_best_int`).
  - All files are self-hosted under `/ocr` through `workerPath`, `corePath` and `langPath` (from the project's local-installation doc).
  - Offline operation is tested end to end in `tests/e2e/offline.spec.ts`; the docs don't say "offline" explicitly.
  - Tesseract.js does not read PDFs.
- **pdf.js** (`pdfjs-dist` 6.5.438, Apache-2.0): the worker is self-hosted under `/pdfjs`, and `getDocument({data})` runs client-side.

## PWA and sharing
- **Web Share Target** (MDN, modified 2026-08-27):
  - not Baseline;
  - files require `POST` with `multipart/form-data`;
  - works only for an **installed** PWA.
  - Safari/iOS support: **unverified**, because MDN's compatibility table did not render. The UI treats it as Android/desktop Chrome only.
- **iOS home-screen web apps** (webkit.org, Safari 15.4 and 16.4 posts): the manifest (`display: standalone`) and manifest icons are supported, and `apple-touch-icon` takes precedence. Offline caching by a service worker on iOS is **unverified** from these sources and is to be tested on a device.

## Speech
- **`SpeechSynthesisVoice.localService`** (MDN): `true` means a local synthesizer; `false` means a remote one, which "might have extra latency, bandwidth or cost". The app prefers local English voices, and when offline it uses only local voices.
- **`SpeechRecognition`** (MDN, 2026-11-16):
  - On some browsers, the default "uses a server-based recognition engine… audio is sent to a web service".
  - `processLocally = true` forces on-device recognition.
  - `SpeechRecognition.available()` and `install()` manage on-device language packs.
  - The Chrome version that supports this is **unverified**; to be probed in Phase 4 before voice commands are used.
