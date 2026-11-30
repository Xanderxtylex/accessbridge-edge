# AccessBridge Edge

**Notices you can hear, and trust.**

Most notices arrive as a photo, a forwarded flyer or a scanned PDF. A screen reader meets one and says "image." AccessBridge Edge turns it into an ordered checklist you can listen to. Every step comes with the sentence it was taken from, so a blind reader can check it without seeing the original. Chrome's built-in Gemini Nano does the work on your own device first, through Firebase AI Logic. Gemini in the cloud is used only when you choose it, and the app asks first. The AI suggests steps. Plain code checks each one against the notice before you hear it.

**Live:** https://accessbridge-ai-rho.vercel.app · **Licence:** Apache-2.0 · Entry for Google **#BuildHybridAI**

## Try it in 60 seconds
1. **Open the live site** and choose **Try a sample notice**. A synthetic flyer photo is read on your device. Nothing is uploaded.
2. Choose **Read without AI**. *Basic reading* lists every date, amount and link, each with the sentence it came from. No AI is involved.
3. Choose **Try a sample notice** in the workspace, then **Make my checklist**. The checklist is labelled "Sample, not a live AI answer". Try **Read all aloud**, or **Show where it says this** on any step.
4. **In Chrome on a computer with the built-in model ready**, paste a notice, set **Run on** to **Automatic**, and choose **Make my checklist**. Steps appear one by one ("Checked 3 of 9 sentences"). Each is marked **Made on this device**, and nothing goes to the cloud.
5. **In any other browser**, a dialog asks **"Send to the cloud?"** before anything leaves your device. "Keep it on this device" gives Basic reading instead.
6. **Offline**, after one visit, the app still opens and Basic reading still works. To read photos and PDFs offline, turn on **Display → Offline reading (8.2 MB)** while you are online.

## The numbers
Measured, with sources in `docs/06-testing-and-evidence.md`. One PC, Chrome 157, synthetic notices.
- **20 of 20** hand-labelled steps found on the device, one sentence at a time. The whole notice in one prompt found **4 of 20**. **0 cloud requests** in every on-device run.
- **First step after about 16 s** (16.5 s) on a live nine-step notice, with all 9 done in 145 s.
- **About 2 s** from a flyer photo to Basic reading, offline, on a desktop processor slowed four times to mimic a budget phone (a 360×640 window). Three runs on their own took 1.9 to 2.0 s. Inside the full parallel test gate, which shares the CPU, the same test takes 4 to 10 s. Offline text recognition can misread small print: in one run it missed a fee.
- **8.2 MB** optional download for offline reading.
- **262 unit and 83 end-to-end tests**, axe checks in normal and high contrast, and a **Lighthouse accessibility score of 100** on both pages.
- **Not yet done:** testing with blind or low-vision users, and a check on a real phone.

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
| Offline Basic reading of the sample flyer | On a desktop processor slowed four times to mimic a budget phone (360×640 window): **about 2 s** (1.9–2.0 s in 3 runs on their own, 29 Nov). The first recorded run took 3.0 s. Runs inside the parallel e2e gate take 4.4–10.1 s |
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
