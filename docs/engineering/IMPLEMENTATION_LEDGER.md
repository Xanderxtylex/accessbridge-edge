# Implementation ledger

Status scale: Planned → Implemented → Locally Tested → Integration Tested → Deployment Verified. Evidence levels E0–E3 are defined in `REVIEW_CONTRACT.md`. Every row cites evidence in `EVIDENCE_REGISTER.md`. Last updated 2026-11-28 (Phase 1, R13–R15) at code commit `b12d217`.

| Feature | Status | Level | Evidence (see register) |
|---|---|---|---|
| Notice validation (size, control/zero-width chars) | Locally Tested | E2 | R1 |
| Proposal schema + safe parsing of truncated/invalid/wrong-shape output | Locally Tested | E2 | R1 |
| Deterministic checker (quote location, dates, amounts, links, mandatory wording) | Locally Tested | E2 | R1 |
| Omission and conflict detection | Locally Tested | E2 | R1 |
| Three separate trust tiers in domain, UI, aria-labels | Locally Tested | E2 | R1, R2 |
| Wording audit (forbidden "verified"/certainty phrasing), unit + rendered page | Locally Tested | E2 | R1, R2 |
| Injection handling (heuristic refusal + schema + checker) | Locally Tested | E2 | R1, R2; `docs/03-security-and-privacy.md` (no prevention claim) |
| UI: entry, checklist, walkthrough, progress, display settings, samples 1–3 | Locally Tested (production build) | E2 | R2 |
| Automated axe scans (normal + high contrast) | Locally Tested, automated only | E2 | R2 |
| Firebase adapter: origin from `inferenceSource`, failure mapping, fallback honesty | Locally Tested **with mocked SDK only** | E2 (mock) | R1 |
| Firebase AI Logic **live** call, `on_device` path (localhost, debug App Check) | **Integration Tested on localhost** (manual live runs; model returned 1 of 7 steps) | E2 | `docs/submission/evidence/03-live-hybrid-results.md` (R9) |
| Firebase AI Logic **live** call, `in_cloud` path (localhost, debug App Check) | **Integration Tested on localhost**; results vary run to run | E2 | same (R9); network record: POST generateContent → 200 |
| Chrome built-in model available + generating on this PC (direct Prompt API) | Observed once, manual | E2 (manual, not automated) | R5, `evidence/01-hardware-feasibility.md` |
| `initializeDeviceModel()` from a user click | Run live from real clicks (probe buttons and the Analyse click) | E2 | R9 |
| App Check, debug provider on localhost | Locally Tested live (token obtained; unregistered token correctly 403; registered token accepted) | E2 | 02/03 evidence docs |
| App Check, reCAPTCHA Enterprise on the deployed origin | **Deployment Verified (manual, owner, once)**: exchangeToken 200, no debug token | E3 | R11, `evidence/04-deployed-results.md` |
| Firebase AI Logic live, `on_device` from the deployed origin | **Deployment Verified (manual, owner, once)**: 0 generateContent requests, badge on-device, 43,107 ms, 1 step | E3 | R11 |
| Firebase AI Logic live, `in_cloud` from the deployed origin | **Deployment Verified (manual, owner, once)**: generateContent 200, badge cloud, 2,587 ms | E3 | R11 |
| Offline + Cloud only fails closed, nothing sent, no checklist | **Deployment Verified (manual, owner, once)** | E3 | R11 |
| Quote *supports* its step (F1): lexical key-term check, condition check, follow-up relevance | Locally Tested; deployed (`dpl_3RXs…`) | E2 | R14 |
| Offline fallback to a ready on-device model (F2) | Locally Tested with real SDK + test-double model; deployed; owner check pending | E2 | R15 |
| Routing policy + pre-send disclosure (Auto / device only / cloud only; consent before cloud) | Locally Tested (unit + e2e); deployed | E2 | R15 |
| Chunked on-device extraction, merge, per-step origin, mixed labelling | Locally Tested (unit, fake provider) | E2 | `tests/unit/router-chunk.test.ts` |
| "Re-check missing items in the cloud" (gap chunks only) | Locally Tested (unit, fake provider); UI deployed; no live run yet | E2 | same |
| Dev-only eval route `/dev/eval` (404 in production) | Implemented; renders under `next dev`; 404 on alias | E2 | R13; numbers pending owner run |
| Debug provider cannot exist in production builds; no secret in build or git history | Locally Tested | E2 | R3 |
| Production dependency audit | Resolved (0 findings via override); override not exercised at runtime | E2 | R4, `docs/03-security-and-privacy.md` |
| Deployment (Vercel) | Production `dpl_3RXsxZD5YLZZVAtsJRzmLWRRLbL9` (code `b12d217`) on `accessbridge-ai-rho.vercel.app`; rollback target `dpl_59zWMHaEzF53XX9mEBU27BhFwxCL` (code `de3c3d0`, owner-verified R11) | E3 (scripted checks); owner UI check pending | R11, R13 |
| NVDA / TalkBack manual testing | Planned | E0 | not performed |
| Testing with blind / low-vision users | Planned | E0 | not performed — never claim |

## Known limitations
- The checker is lexical: it shows a quote is present and values fit it; it cannot detect a model's misreading. **Observed on the deployed origin (F1): an existing but non-supporting quote was shown as "Source located".** Observed: Chrome's local model omitted a task in a direct test (R5).
- English date formats only; numeric dates read day-first and flagged ambiguous when both parts ≤ 12.
- No CSP header yet (P2). No rate limiting of our own (Firebase App Check/quotas for the cloud path).
- Progress is in memory only (by design).

## External blockers (owner)
1. ~~Firebase project and local config~~ done (2026-11-26). Still open: Vercel environment variables for the deployed build, API-key referrer restriction, App Check domain list vs the actual deployed domain (see EVIDENCE_REGISTER R10).
2. chrome://on-device-internals screenshot (the browser tool cannot open chrome:// pages).
3. Public GitHub repo creation (approval) and confirmation of the Apache-2.0 choice.
4. Decision on the existing production-target sample-only deployment (keep / remove).
5. YouTube account and recording; Devpost and DSN submissions.
6. DSN owner facts: `docs/dsn/claims-register.md` section C.
