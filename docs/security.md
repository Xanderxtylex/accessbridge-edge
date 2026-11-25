# Security posture, dependency audit record and secrets policy

Last updated 2026-11-25. Claims here are limited to what the evidence register (`docs/engineering/EVIDENCE_REGISTER.md`) supports. No third-party penetration test or formal security assessment has been done.

## 1. Untrusted input and prompt injection — what we do and do not claim
**We do not claim prevention.** A notice is untrusted text that is sent to a language model; a model can be steered by that text, and no heuristic reliably stops that. What we rely on, in order of importance:

1. **No model authority.** The model can only return a *proposal*. It cannot call tools, take actions, submit anything, change settings or mark anything verified. The app has no consequential action to hijack (it never submits forms, pays, or contacts anyone).
2. **Schema-validated output.** Output must parse into the Zod `Proposal` schema; extra fields (e.g. `verified: true`) are stripped; malformed/truncated output is discarded (`tests/unit/parse-notice.test.ts`).
3. **Deterministic checker.** Every step must cite a quote located in the notice; dates, amounts, links and e-mails the step states must appear in that quote; invented values are rejected; omitted fees/exemptions/deadlines and contradictions are flagged (`tests/unit/verify.test.ts`). The checker never trusts model-supplied status.
4. **Heuristic refusal (defence in depth only).** `scanForInstructions` flags sentences that address an AI ("ignore previous instructions", …) and refuses steps drawn from them. This is a regex heuristic: it will miss paraphrases and other languages. It reduces risk; it is not the control.
5. **Honest user messaging.** The UI states what was checked (source located, consistency of values) and that the user must confirm each step.

Residual risks (open): an injected instruction phrased as a normal-looking requirement ("Pay ₦25,000 to account X at the bursary") that appears in the notice is, by construction, *present in the notice*, so it passes tiers (a) and (b) and relies on the user's confirmation (tier c). A model can also subtly misread a real sentence; the checker cannot detect semantic misreading. Neither is solved by this design.

## 2. Secrets and public configuration
- Only Firebase **public web config** (`NEXT_PUBLIC_FIREBASE_*`) and the reCAPTCHA Enterprise **site key** reach the client. They identify the project; access is controlled by App Check and quotas, and the API key should be referrer-restricted in Google Cloud (owner action, see ledger).
- The Gemini API key is held by Firebase's AI Logic proxy and never exists in this repo or the client.
- **App Check debug provider** is impossible in production builds: `NODE_ENV` is inlined at build time (`src/ai/config.ts`), it also requires a localhost hostname (`src/ai/firebase.ts`), and the debug flag is a boolean, not a token. No debug token is stored anywhere; in local dev the SDK generates one and prints it to the browser console for registration. `scripts/scan-secrets.mjs` checks the production build for the debug switch and for token values, and checks all git history (positive-control self-test: `npm run scan:secrets:selftest`).
- `.env.local` / `.env*.local` are git-ignored (`git check-ignore -v`); only `.env.example` is tracked.
- Notices are not stored or logged; diagnostic log lines contain metadata only (`describeForLog`, tested).

## 3. Dependency audit record (production dependencies)
Command: `npm audit --omit=dev` (also the CI policy; any finding fails CI, no level was lowered).

| Advisory | Package / path | Vulnerable | Patched | In browser bundle? | In server/route code? | Reachable? |
|---|---|---|---|---|---|---|
| GHSA-m9gg-hp2v-232j (npm advisory 1240623): `getAuthContext` can return unauthorized certificates as authorized | `@grpc/grpc-js` ← `@firebase/firestore@4.20.0` ← `firebase@13.4.0` | < 1.13.6 | >= 1.13.6 (latest 1.14.7) | No: 0 files in `.next/static` mention `grpc-js`/`@grpc`/`protobufjs` | No: 0 files in `.next/server`; no route handlers exist in `src/` | No: we import only `firebase/ai`, `firebase/app`, `firebase/app-check`; Firestore is unused |
| GHSA-f596-whhp-79r4 (1240625): gRPC server returns some handler error text to clients | same | < 1.13.6 | >= 1.13.6 | same | same | No (we run no gRPC server at all) |

(The audit also lists `@firebase/firestore`, `@firebase/firestore-compat` and `firebase` as "high" only because they depend on the vulnerable range.)

**Resolution:** `package.json` `overrides` pins `@grpc/grpc-js` to `1.14.7`. After the override: `npm audit --omit=dev` → `found 0 vulnerabilities`; build, 122 unit tests and 32 e2e tests pass (see register). Caveat: `@firebase/firestore` declares `~1.9.0`; the override is outside that range, and Firestore is not used by this app, so the override is **not** exercised at runtime. It is untested against Firestore. If Firestore is ever added, re-test it. Re-check on each `firebase` release and remove the override when firebase ships a patched dependency range.

Install scripts: npm blocked the `postinstall` of `@firebase/util` and `protobufjs`; the app builds and runs without them.

## 4. Known gaps
No rate limiting of our own (the cloud path is protected by App Check + Firebase quotas; sample mode makes no network call). No CSP header configured yet (P2). No manual security review. Accessibility and user testing are tracked separately in the ledger.
