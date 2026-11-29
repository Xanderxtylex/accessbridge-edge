# AccessBridge Edge

**Notices you can hear, and trust.** AccessBridge turns flyers, screenshots, PDFs and messages into clear spoken steps. Each step is linked to the exact words it came from. It runs on your own device whenever it can, even offline.

Built for blind and low-vision people, with **Firebase AI Logic hybrid inference**: Chrome's built-in Gemini Nano on the device first, and Google Gemini in the cloud only if you agree.

**Live:** https://accessbridge-ai-rho.vercel.app · **Licence:** Apache-2.0 · Entry for Google **#BuildHybridAI**

## Try it in 60 seconds
1. **Open the live site** and choose **Try a sample notice**.
   - A synthetic WhatsApp-style flyer is read **on your device** by local text recognition. Nothing is uploaded.
   - Choose **Read without AI** to see *Basic reading*: every date, amount and link found by plain code, each with the sentence it came from.
2. **Choose Try a sample notice in the workspace**, then **Make my checklist**.
   - You get a labelled sample checklist ("Sample, not a live AI answer").
   - Choose **Read all aloud**, or **Show where it says this** on any step to highlight the exact sentence.
3. **Any Chrome or other browser**: paste your own notice and choose **Make my checklist**.
   - If the browser can't run an on-device model, a dialog asks **"Send to the cloud?"** before anything leaves your device. Choosing "Keep it on this device" gives Basic reading instead.
4. **Chrome on a computer with its built-in model ready**: choose **Run on: Automatic**.
   - Steps are made **on your computer** and appear one by one ("Checked 3 of 9 sentences").
   - Each step is marked **Made on this device**, and no request goes to the cloud.
5. **Offline**: after one visit, turn off your connection and open the app. You can still read a notice with **Basic reading**.
   - To read photos and PDFs offline, turn on **Display → Offline reading (8.2 MB)** first.

## What makes it different: the AI proposes, code decides
- **The model only suggests steps.** Plain code (`src/core/verify.ts`) then checks every step against your notice:
  - The cited sentence must really be in the notice.
  - Every date, amount and link in the step must appear in that sentence.
  - Contradictions, ambiguous dates ("03/12" could be 3 December or 12 March) and relative dates ("this Sunday") are stated, never silently resolved.
  - Text that tries to instruct the AI is ignored.
- **Sentences that might matter but became no step** are listed under "Also in your notice", so nothing is dropped silently.
- **Where each step was made** ("Made on this device" / "Made in the cloud") comes from the SDK's `inferenceSource`, never from a setting.
- **Sentence mode** (the default on devices):
  - Code picks the sentences that may hold a step, and the on-device model judges one at a time.
  - In our eval on 4 synthetic notices it found **20 of 20** hand-labelled steps, against **4 of 20** when the whole notice went in one prompt (`docs/submission/evidence/05-on-device-eval.md`).
- **Reliability safeguards:**
  - Steps appear as they are found, and Cancel keeps them.
  - If the device model stops answering, a 60-second watchdog resets it once, then offers to finish in the cloud (after you agree) or show Basic reading.

## Measured (see `docs/06-testing-and-evidence.md` for sources and limits)

| What | Result |
|---|---|
| On-device eval, 28 Nov, Chrome 157, one PC | Recall on 4 notices: sentence mode **20/20**, in parts 8/20, single prompt 4/20. **0 cloud requests** in every run |
| Registration notice on the live site, 29 Nov | **9 steps** made on this device: first step after **16 s**, all done in **145 s**, **0 cloud requests**. Before sentence mode, the same notice gave 2 steps (28 Nov) |
| Offline Basic reading of the sample flyer | **3.0 s** from photo to facts, at 360×640 with 4× CPU throttling (desktop CPU, not a real low-end phone) |
| Offline reading download | **8,241,862 bytes**, measured in the browser |
| Up-front JS (gzip) | `/` 184.9 KiB, `/app` 201.7 KiB. Budgets are enforced in the build |
| Lighthouse mobile, live site (single runs) | Performance `/` 78–85, `/app` 73–77 (target 95 not met). Accessibility 100 |
| Tests (gate `npm run verify`) | 262 unit, 83 end-to-end (desktop + mobile emulation), axe checks, UI design guards |

## Honest limits
- **Users:** not yet tested with blind or low-vision users.
- **On-device reliability:** Chrome's built-in model sometimes stalls. Two of five automated notices on 29 Nov hit the watchdog: the app recovered and offered the cloud or Basic reading.
- **Cloud path:** a human check on the earlier production build saw "In the cloud … 6,329 ms" (28 Nov). In automated browsers, App Check (reCAPTCHA Enterprise) correctly refuses requests, so the current build's cloud path has no automated proof.
- **Phones:** the installable web app has been tested in emulation, not on a real phone.
- **Planned, not built:** native Android and iPhone apps, WhatsApp, voice commands (`docs/07-future-build-roadmap.md`).

## Run it yourself
```bash
npm ci
cp .env.example .env.local   # add your own Firebase web config and reCAPTCHA Enterprise site key; never commit it
npm run dev                  # http://localhost:3000 (landing) and /app (workspace)
npm run verify               # the full gate: types, lint, UI guards, unit, build + JS budget, secret scan, e2e, audit
```
Without Firebase settings, the app still runs. The samples, local OCR and Basic reading work; live AI is honestly shown as unavailable.

## Where Firebase AI Logic is called
`src/ai/firebase.ts` handles all Firebase AI Logic calls:
- `getGenerativeModel` with `InferenceMode.PREFER_ON_DEVICE`, `ONLY_ON_DEVICE` or `ONLY_IN_CLOUD`;
- JSON-schema-constrained output;
- App Check with reCAPTCHA Enterprise;
- a single fallback to a second **Gemini** model on cloud 429/5xx errors. It never falls back to a non-Google provider.

## Docs
- [00 Overview](docs/00-overview.md)
- [01 Architecture](docs/01-system-architecture.md)
- [02 How we check](docs/02-verification.md)
- [03 Security and privacy](docs/03-security-and-privacy.md)
- [04 Platform capabilities](docs/04-platform-capabilities.md)
- [05 Accessibility](docs/05-accessibility.md)
- [06 Testing and evidence](docs/06-testing-and-evidence.md)
- [07 Roadmap](docs/07-future-build-roadmap.md)
- [UI review](docs/ui-review.md)
- [Evidence register](docs/engineering/EVIDENCE_REGISTER.md)
