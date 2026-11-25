# AccessBridge AI — from information to independence

Paste a university notice; get an ordered checklist, each step linked to its source sentence and checked for consistency, designed for keyboard and screen-reader use. Every step shows the exact sentence of your notice behind it. AI output is treated as a *proposal*: deterministic code checks the quote, dates, amounts, links, omissions and conflicts, and never lets the model certify itself.

> Status: working vertical slice with a labelled sample mode. Live AI needs Firebase configuration (below) and has not yet been run against a real Firebase project. No manual screen-reader testing and no testing with blind or low-vision people has been done. See `docs/engineering/EVIDENCE_REGISTER.md`.

## Run
```bash
npm ci
cp .env.example .env.local   # fill in Firebase values for live AI; without them only labelled sample mode works
npm run dev                  # http://localhost:3000
```
Gate (one command): `npm run verify` = typecheck, lint, unit tests, production build, secret-scan self-test and scan, browser tests (Playwright + axe), production dependency audit.
Deployed-URL smoke test: `SMOKE_URL=https://<deployed-origin> npm run test:smoke`.

## How inference works
Firebase AI Logic hybrid SDK (`firebase/ai`) in the browser: `PREFER_ON_DEVICE` (Chrome's built-in Gemini Nano, desktop Chrome 139+, model prepared on a user gesture) with cloud fallback, or cloud only. App Check is required; without it no request is made. For local development only, the App Check debug provider can be enabled with `NEXT_PUBLIC_APPCHECK_DEBUG=1` under `npm run dev`; it cannot exist in a production build. See `docs/security.md`. The result card reports the origin from `response.inferenceSource`, not from your preference. Sample mode replays stored fixtures and is labelled "no AI used".

## Layout
`src/domain` pure logic (schema, extraction, verifier) · `src/ai` provider adapters · `src/workflow` pipeline · `src/app` UI · `src/fixtures` synthetic fictional notices · `tests/` unit + e2e · `docs/` decisions, evidence, submission material.

## Privacy & security
Notice text stays in memory, is never stored or logged, and is sent only to Google's cloud AI when cloud inference is used (disclosed in the UI). No secrets in the repo; Firebase web config is public identifiers protected by App Check. Notices are untrusted input.

Licence: Apache-2.0. Riverbend University and all fixtures are fictional.
