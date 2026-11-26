# Live Firebase AI Logic hybrid results (localhost, development build)

Run on 2026-11-26 (UTC timestamps below) in the owner's desktop Chrome 157.0.8103.79, Windows 11, on `http://localhost:3000` with `npm run dev`, App Check **debug provider** (owner-registered token; no token appears in this repository, any log or this document), project `accessbridge-ai-d0776`, cloud model `gemini-3.5-flash-lite` (SDK default for firebase 13.4.0). Clicks were real input events, so `initializeDeviceModel()` ran inside a user gesture. Origins below are **what the SDK reported in `response.inferenceSource`**. Notice text is the synthetic Riverbend sample (Sample 1). The browser console was never read.

## A. Probe runs (`/dev/hybrid`, metadata only)
| # | SDK mode | `inferenceSource` | Latency | Output parsed | Tasks | Checker result |
|---|---|---|---|---|---|---|
| 1 | `only_on_device` | **on_device** | 34,017 ms | ok | 1 | needs_review (1 step; others missing) |
| 2 | `prefer_on_device` | **on_device** | 25,407 ms | ok | 1 | needs_review |
| 3 | `only_in_cloud` | **in_cloud** | 30,571 ms | ok | 7 | checked (7 of 7 source located) |
| 4 | `prefer_in_cloud` | **in_cloud** | 5,642 ms | ok | 7 | checked (7 of 7) |
| 5 | `only_in_cloud` (network capture) | in_cloud | 6,996 ms | ok | 7 | checked |

Network record for run 5 (URL and status only): `POST https://firebasevertexai.googleapis.com/v1beta/projects/accessbridge-ai-d0776/models/gemini-3.5-flash-lite:generateContent` → **200**. Before this, in a throwaway headless profile with an unregistered debug token, the App Check exchange returned the expected 403 (see 02 log).

## B. Product UI runs (the real app, not the probe)
| Path chosen | Badge shown (from SDK result) | Latency | Result |
|---|---|---|---|
| Live AI, "Prefer on this device" | "On this device (Chrome's built-in model)" | 26,469 ms | 1 step; **6 sentences flagged "may have been left out"** (fee, receipt upload, deadline, exemption, outstanding results) |
| Live AI, "Cloud only" (first attempt) | none: error banner "AI service is busy or its free quota is used up" after ~3.5 s | n/a | **Unexplained transient failure.** The same call succeeded seconds later via the probe. The classifier matched a bare `rate` pattern too loosely; tightened and tested (`tests/unit/firebase-adapter.test.ts`). The real cause of that one failure is **unknown** |
| Live AI, "Cloud only" (retry) | "In the cloud (Google Gemini through Firebase AI Logic)" | 12,193 ms | 7 steps, banner "A source was found for every step. Your confirmation is still needed." |
Screenshots: `screenshots/product-ui-on-device-badge-and-omissions.jpg`, `screenshots/product-ui-cloud-badge.jpg`, `screenshots/probe-page-all-four-modes.jpg`.

## C. Findings (adverse results included)
1. **Both Firebase paths work on localhost**, and the UI badge matches the SDK's reported source. `PREFER_ON_DEVICE` really ran on-device once `initializeDeviceModel()` had been called from the click; the production UI now does that inside the Analyse click (it previously would have silently used the cloud for an already-`available` model).
2. **The on-device model is weak at this task.** In 3 of 3 on-device runs (2 probe, 1 UI) it returned **1 of 7 steps**. The checker flags the rest as possibly omitted, so the failure is visible, but the product is not "the local model produces the checklist". Say so in the demo and the submission.
3. **Cloud results vary between runs even at temperature 0.** Post-tweak runs: 7/7 checked (twice), 5 supported + 2 needs_review (once), and once 5 supported + 2 **unsupported** because two quotes were not verbatim (`QUOTE_NOT_FOUND`), with 2 omissions flagged. The checker rejected them as designed. Sample size is small; no accuracy figure is claimed.
4. **Prompt over-asked for dates.** The first cloud run produced many "ask for the date" follow-ups for steps that never had a deadline. Prompt tightened; follow-ups dropped to 0 in all later runs.
5. **Cold-start latency**: first cloud call 30 s, later calls 2–12 s. A live demo should warm up first.

## D. What this does and does not establish
- Established: local Chrome built-in model runs (direct Prompt API test, 01 doc); **Firebase SDK integration works on localhost for on-device and cloud**, with App Check (debug provider) accepted.
- NOT established: the deployed origin (reCAPTCHA Enterprise provider, domain `accessbridge-ai-rho.vercel.app`) has not been tested; the "Gemini Nano 4" vs Chrome manifest `v3Nano` question is unresolved; no manual screen-reader test; no user testing; runs were manual (not an automated regression suite).
