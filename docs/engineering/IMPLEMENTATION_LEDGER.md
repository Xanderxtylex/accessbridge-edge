# Implementation ledger

Status scale: Planned → Implemented → Locally Tested → Integration Tested → Deployment Verified. Evidence levels E0–E3 are defined in `REVIEW_CONTRACT.md`. Every row cites evidence in `EVIDENCE_REGISTER.md`. Last updated 2026-11-25 at code commit `3cf46f2`.

| Feature | Status | Level | Evidence (see register) |
|---|---|---|---|
| Notice validation (size, control/zero-width chars) | Locally Tested | E2 | R1 |
| Proposal schema + safe parsing of truncated/invalid/wrong-shape output | Locally Tested | E2 | R1 |
| Deterministic checker (quote location, dates, amounts, links, mandatory wording) | Locally Tested | E2 | R1 |
| Omission and conflict detection | Locally Tested | E2 | R1 |
| Three separate trust tiers in domain, UI, aria-labels | Locally Tested | E2 | R1, R2 |
| Wording audit (forbidden "verified"/certainty phrasing), unit + rendered page | Locally Tested | E2 | R1, R2 |
| Injection handling (heuristic refusal + schema + checker) | Locally Tested | E2 | R1, R2; `docs/security.md` (no prevention claim) |
| UI: entry, checklist, walkthrough, progress, display settings, samples 1–3 | Locally Tested (production build) | E2 | R2 |
| Automated axe scans (normal + high contrast) | Locally Tested, automated only | E2 | R2 |
| Firebase adapter: origin from `inferenceSource`, failure mapping, fallback honesty | Locally Tested **with mocked SDK only** | E2 (mock) | R1 |
| Firebase AI Logic **live** call, `on_device` path | **Implemented, not run** | E1 | blocked: no Firebase config |
| Firebase AI Logic **live** call, `in_cloud` path | **Implemented, not run** | E1 | blocked: no Firebase config |
| Chrome built-in model available + generating on this PC (direct Prompt API) | Observed once, manual | E2 (manual, not automated) | R5, `evidence/01-hardware-feasibility.md` |
| `initializeDeviceModel()` from a user click | Implemented (button), not run live | E1 | `src/ai/firebase.ts`, `AccessBridgeApp.tsx` |
| App Check (reCAPTCHA for deployed builds) | Implemented, **not configured, not exercised** | E1 | blocked |
| Debug provider cannot exist in production builds; no secret in build or git history | Locally Tested | E2 | R3 |
| Production dependency audit | Resolved (0 findings via override); override not exercised at runtime | E2 | R4, `docs/security.md` |
| Deployment (Vercel) | Sample-only build deployed; smoke tests passed against it; **target is production, not preview — owner decision pending**; stale vs current code; live AI not configured there | E3 for the sample-only build only | R6 |
| NVDA / TalkBack manual testing | Planned | E0 | not performed |
| Testing with blind / low-vision users | Planned | E0 | not performed — never claim |

## Known limitations
- The checker is lexical: it shows a quote is present and values fit it; it cannot detect a model's misreading. Observed: Chrome's local model omitted a task in a direct test (R5).
- English date formats only; numeric dates read day-first and flagged ambiguous when both parts ≤ 12.
- No CSP header yet (P2). No rate limiting of our own (Firebase App Check/quotas for the cloud path).
- Progress is in memory only (by design).

## External blockers (owner)
1. Firebase project (Gemini Developer API backend), web config in `.env.local`, App Check reCAPTCHA Enterprise key, Google Cloud API-key referrer restriction.
2. chrome://on-device-internals screenshot (the browser tool cannot open chrome:// pages).
3. Public GitHub repo creation (approval) and confirmation of the Apache-2.0 choice.
4. Decision on the existing production-target sample-only deployment (keep / remove).
5. YouTube account and recording; Devpost and DSN submissions.
6. DSN owner facts: `docs/dsn/claims-register.md` section C.
