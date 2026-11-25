# Implementation ledger

Status scale: Planned → Implemented → Locally Tested → Integration Tested → Deployment Verified.
Last updated: 2026-11-25. Only measured results are recorded.

| Feature | Status | Evidence |
|---|---|---|
| Notice validation (size, control chars, zero-width) | Locally Tested | `tests/unit/parse-notice.test.ts` |
| Proposal schema (Zod) + JSON schema for model | Locally Tested | `tests/unit/parse-notice.test.ts` |
| Safe model-output parsing (truncated/invalid/wrong shape/prose) | Locally Tested | same |
| Deterministic verifier (quote span, dates, amounts, links, mandatory wording) | Locally Tested | `tests/unit/verify.test.ts` |
| Omission detection (uncovered fee/exemption/deadline/mandatory) | Locally Tested | same |
| Conflict detection (dates per topic, amounts per labelled fee) | Locally Tested | same |
| Prompt-injection handling (scan + refuse steps drawn from it) | Locally Tested | same + `workflow.test.ts` |
| Workflow notice→verified plan with fake providers (errors, timeouts) | Locally Tested | `tests/unit/workflow.test.ts` |
| UI: entry, results, checklist, walkthrough, progress, display settings | Locally Tested (sample mode, prod build) | `tests/e2e/journey.spec.ts` (desktop+mobile) |
| axe scan (normal + high contrast) | Locally Tested (automated only) | `tests/e2e/journey.spec.ts` |
| Firebase AI Logic hybrid adapter (`src/ai/firebase.ts`) | **Implemented, NOT run against a live Firebase project** | blocked: no Firebase project/App Check config supplied |
| On-device (Gemini Nano) path | **Implemented, untested** | needs Chrome desktop + Firebase config |
| Cloud path | **Implemented, untested** | needs Firebase config |
| Capability probe (`LanguageModel.availability`) | Locally Tested (headless Chromium reports unsupported) | e2e shows honest message |
| Deployment | Planned | none |
| NVDA / TalkBack manual tests | Planned | none performed |
| Blind/low-vision user testing | Planned | none performed — do not claim |

## Known limitations
- Verification is lexical: it proves the quote and stated values are in the notice, not that the step is semantically right.
- Date parsing handles English formats only; numeric dates are read day-first and flagged ambiguous when both parts ≤ 12.
- `npm audit --omit=dev`: 4 high findings, one transitive chain (`@grpc/grpc-js` ← `@firebase/firestore` ← `firebase`). Not imported by our code or browser bundle; auto-fix would downgrade to firebase 9 (loses AI Logic). Accepted; re-check on each firebase release.
- Progress is in memory only (by design).

## External blockers (need product owner)
1. Firebase project (Gemini Developer API backend enabled), web app config, App Check key or debug token → fill `.env.local`.
2. Google Account Quota form (final sprint request deadline 25 Nov 10:00 PT has likely passed; free tier suffices per rules).
3. Public GitHub repo creation + approval to publish; confirm Apache-2.0 licence choice.
4. Hosting approval (Vercel or Firebase Hosting) and any custom domain.
5. YouTube account for the ≤3-minute English demo video.
6. DSN: team details, residency in Nigeria, real experience evidence, lived-experience plan (see `docs/dsn/`).
