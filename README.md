# AccessBridge Edge (Google #BuildHybridAI edition)

Blind and low-vision people everywhere receive important notices from school, work, government, health services and housing. These often arrive as images, PDFs or messages that screen readers can't read, or as AI summaries they can't double-check. **AccessBridge Edge turns them into spoken steps, each proven against its source sentence. It runs on the user's own device whenever possible, including offline.**

> **Status:** work in progress for the contest. The text input path is live at https://accessbridge-ai-rho.vercel.app.
> - **No user study has been done.** No testing with blind or low-vision people has taken place, and no manual screen-reader testing.
> - **Claims are limited to the evidence** in `docs/engineering/EVIDENCE_REGISTER.md`.
> - **English only** at launch.

## How it works
- The AI proposes and deterministic code decides. Model output is untrusted.
- Only `src/core/verify.ts` (with `src/core/support.ts`) assigns a step's status. It checks:
  - that the quote is in the notice, and that it supports the step (key terms and negation);
  - the dates, amounts and links in the step;
  - mandatory wording, conflicts, omissions and conditions.
- Each step's origin (on this device, in the cloud, or mixed) comes from the SDK's `response.inferenceSource`.
- See `docs/01-system-architecture.md` for the diagram and the routing table.

### Where Firebase AI Logic is called
- **`src/ai/firebase.ts`:**
  - `getModel()` calls `getAI` and `getGenerativeModel`, with an `InferenceMode` and App Check (reCAPTCHA Enterprise).
  - `prepareDeviceModel()` calls `initializeDeviceModel`, from a user gesture.
  - `createFirebaseProvider().analyse()` calls `generateContent` and reads `inferenceSource`.
- **`src/workflow/analyse.ts`:** chunked on-device runs, plus `recheckGaps()`, which sends only the chunks with gaps to the cloud.

### Two SDK behaviours we guard against (firebase 13.4.0)
1. **`PREFER_ON_DEVICE` silently falls back to the cloud** whenever the device model isn't available. AccessBridge uses it only after the user has agreed to cloud fallback. Otherwise it runs `ONLY_ON_DEVICE`, and the cloud needs an explicit confirmation.
2. **With no built-in model in the browser (no `LanguageModel` global), the SDK sends even `ONLY_ON_DEVICE` requests to the cloud.** AccessBridge refuses such a request before it reaches the SDK: "This browser cannot run the on-device model. Nothing was sent."

Details and tests are in `docs/03-security-and-privacy.md`.

## Run
```bash
npm ci
cp .env.example .env.local   # Firebase web config for live AI; without it only the labelled sample mode works
npm run dev                  # http://localhost:3000
```
- **Gate:** `npm run verify` runs typecheck, lint, unit tests, the production build, the secret scan, the browser tests (Playwright + axe) and a dependency audit.
- **Live suites** use installed Chrome on a dedicated test profile, `%LOCALAPPDATA%\AccessBridgeTestProfile`:
  - `npm run ondevice:prepare`: one-time on-device model download.
  - `npm run smoke:prod`: production smoke tests against the alias.
  - `npm run smoke:ondevice`: real on-device runs, plus the `/dev/eval` run.

## Layout
- `src/core`: pure logic. Schema, extraction, verifier, quote support, router, chunker, eval scoring.
- `src/ai`: SDK adapters.
- `src/workflow`: the pipeline.
- `src/app`: the UI.
- `fixtures/conformance`: shared verifier contract (synthetic data).
- `tests`: unit, e2e and live tests.
- `docs`: architecture, security, evidence.

## Privacy
- Notice text is held in memory only. It is never stored or logged.
- It leaves the device only after the user is told and agrees.
- All fixtures are synthetic and labelled. Riverbend and Lagoon City universities are fictional.

Licence: Apache-2.0 (licence file to be added at release).
