# Security and privacy (AccessBridge Edge)

Last updated 2026-11-28 (sections 0 and 2 revised; the rest dates from 2026-11-25). Claims here are limited to what the evidence register (`docs/engineering/EVIDENCE_REGISTER.md`) supports. No third-party penetration test or formal security assessment has been done.

## 0. Hybrid privacy: nothing leaves the device without the user's consent
Two behaviours of the installed Firebase AI Logic SDK (`firebase` 13.4.0, `@firebase/ai`, `callCloudOrDevice` and `chromeAdapterFactory` in `node_modules/@firebase/ai/dist/esm/index.esm.js`) matter for privacy. Both were read from the shipped source; they are not inferred.

1. **`PREFER_ON_DEVICE` falls back to the cloud silently.** If `ChromeAdapter.isAvailable()` is false, the request goes to the cloud. That happens when the model is not yet downloaded or initialised, or when the request is not on-device compatible. Nothing tells the user.
   **Control:** the product uses `PREFER_ON_DEVICE` only after the user ticks "If this device cannot do it, send my notice to Google's cloud without asking again". Otherwise it uses `ONLY_ON_DEVICE`, which never contacts the cloud. Sending to the cloud then needs an explicit "Send to Google's cloud and analyse" confirmation (`src/core/router.ts`).
2. **A "device only" request goes to the cloud when the browser has no built-in model at all.** If `window.LanguageModel` is absent, the SDK creates no Chrome adapter, and `callCloudOrDevice` calls the cloud **even in `ONLY_ON_DEVICE` mode**.
   **Control:** before calling the SDK in device-only mode, `createFirebaseProvider().analyse()` (`src/ai/firebase.ts`) checks for `LanguageModel` and refuses with "This browser cannot run the on-device model. Nothing was sent." This is covered by unit tests (`tests/unit/firebase-adapter.test.ts`) and by e2e tests that block and count every cloud request (`tests/e2e/hybrid-routing.spec.ts`).

Other controls:
- **Disclosure:** a "What will happen" box shows the routing decision and its privacy consequence before the click.
- **Cloud only:** this mode keeps a persistent notice on screen.
- **Re-check in the cloud:** "Re-check missing items in the cloud" sends only the chunks with gaps, and states how many chunks and characters before sending.
- **Origin labels:** each step's origin comes from `response.inferenceSource`. Runs that used both places are labelled "Mixed", with counts.
- **Device errors:** errors in device-only mode are labelled as device errors and never as cloud quota or App Check problems. (Chrome reports a model download blocked by disk space as `QuotaExceededError`.)
- **Offline:** being offline never queues anything for the cloud.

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
- **Web client:** calls Gemini only through Firebase AI Logic, whose proxy holds the credentials. No Gemini key exists in the client.
- **WhatsApp channel (server side, Phase 5):** `GEMINI_API_KEY` exists for this channel only. It is restricted to `generativelanguage.googleapis.com`.
- **Firestore service account:** `accessbridge-edge-firestore@accessbridge-ai-d0776` holds `roles/datastore.user` only, with one user-managed key, stored base64-encoded as `FIREBASE_SERVICE_ACCOUNT_B64`.
- **Where server secrets live:** in `.env.local`, which is git-ignored, and later in Vercel Production as sensitive variables. They never use the `NEXT_PUBLIC_` prefix and were never printed. The temporary key file was deleted after encoding.
- **Firestore:** the `(default)` database is in `africa-south1`. `firestore.rules` denies **all** client reads and writes; only the server Admin SDK, which bypasses rules, may use it, for message-ID dedupe and rate limits. It holds hashed phone numbers with a TTL and **no message content**.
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
