# Evidence register

One row per claim: what proves it, at which commit, and what is still unverified. Written by the implementer; **not an approval**. Reproduce with `npm run verify`.

Code commit for the numbered runs below: `de3c3d0` (2026-11-26; supersedes the 2026-11-25 run at `3cf46f2`). Machine: Windows 11, Node 24.19.0, Chrome 157.0.8103.79 (see `docs/submission/evidence/01-hardware-feasibility.md`).

## Raw output of the final gate (`npm run verify`, exit code 0, run 2026-11-26 at `de3c3d0`, Firebase env present)
Excerpt of `verify-output.txt` (git-ignored; re-run to regenerate):
```
 Test Files  5 passed (5)
      Tests  146 passed (146)
✓ Compiled successfully
secret scan (all): 172 build files, 10 commits scanned; public web key known (allowed in client bundle only)
no findings
  34 passed (Playwright: desktop + mobile projects)
found 0 vulnerabilities

Same 34 browser tests also passed in the unconfigured state (production build with all NEXT_PUBLIC_FIREBASE_* and the reCAPTCHA site key blanked in the process environment, which mirrors CI).
```
(typecheck and lint ran first in the same command and exited 0.)

| ID | Claim | Proof | Commit | Still unverified |
|---|---|---|---|---|
| R1 | Verifier, tiers, wording, parsing, workflow, config selection, dev-logging hygiene and Firebase adapter mapping behave as specified | `npm test` → 146 passed (`tests/unit/*.test.ts`) | de3c3d0 | Firebase adapter tested with a **mocked** SDK: proves our mapping, not that Firebase works |
| R2 | Production build serves the app; sample workflow, walkthrough, tiers, wording audit on rendered page, error recovery, injection sample, axe scans pass at desktop and mobile, with and without Firebase configured | `npm run test:e2e` → 34 passed (both states) | de3c3d0 | axe is automated only; **no manual NVDA/TalkBack test; no testing with blind or low-vision users** |
| R3 | No secret or debug-mode switch in the production build; no secret in 10 commits of history; scanner can detect each rule | `npm run scan:secrets:selftest`; `npm run scan:secrets` → "no findings" | de3c3d0 | Scanner pattern-based. The public web key is now known, so the allowed-public-key branch is exercised (all matches equalled the public key; none differed). History scan excludes one file (`scripts/scan-secrets.mjs`) whose commit `e09788f` held the scanner's own fake test samples (verified by file and commit) |
| R4 | Production dependency audit is clean | `npm audit --omit=dev` → 0 vulnerabilities after override `@grpc/grpc-js` 1.14.7; before: 4 high, GHSA-m9gg-hp2v-232j and GHSA-f596-whhp-79r4; bundle search found 0 files with grpc/protobufjs | 3cf46f2 | Override sits outside the `~1.9.0` range Firestore declares; Firestore is unused so it is not exercised; not tested against Firestore |
| R5 | Chrome's built-in model is `available` and generates schema-constrained JSON on this PC | Manual run in Chrome 157 via the browser tool: `LanguageModel.availability()` = `available`; create 7,533 ms; prompt 10,787 ms; output captured in `evidence/01-hardware-feasibility.md` | ab55bed | One manual run; not via Firebase; model omitted one of two tasks; `chrome://on-device-internals` not captured; manifest says `v3Nano` while the rules say "Gemini Nano 4" |
| R6 | A deployed origin serves the sample workflow and honestly shows Live AI as unavailable | `SMOKE_URL=https://accessbridge-ai-rho.vercel.app npm run test:smoke` → 3 passed (run against a build from the working tree just before `3cf46f2`; docs-only differences at that time, but sample 3 and later changes are **not** in that deployment) | n/a | Deployment target is **production** (first deploy of a new Vercel project), not preview; live Firebase call from the deployed origin **not tested**; App Check domain/key not configured |
| R7 | Rule sentences pinned | `docs/submission/rules-excerpt.md`, read in Chrome 2026-11-25 | ab55bed | Rules may be amended; re-read before submitting |
| R8 | Hybrid claim | **GO for the deployed origin (manual, once)**: R9 (localhost) + R11 (production alias, reCAPTCHA Enterprise). Step quality still weak (F1, 1-step on-device output) | n/a | Repeatable/automated deployed runs, "Nano 4" question, manual accessibility, user testing |
| R9 | Firebase AI Logic on_device and in_cloud both ran live, badge from `inferenceSource` | `docs/submission/evidence/03-live-hybrid-results.md` + `screenshots/`; 2026-11-26, Chrome 157, localhost, debug App Check; network record POST `.../models/gemini-3.5-flash-lite:generateContent` → 200 | 7bb3413..e53cc57 plus uncommitted changes at run time (committed after) | Manual runs, not automated; on-device returned 1 of 7 steps in all 3 runs; cloud varied (one run with 2 non-verbatim quotes rejected); one unexplained transient cloud failure in the UI; deployed origin untested |
| R10 | App Check domain list | Owner's screenshots: key domain list is `accessbridge-ai-rho.vercel.app` only | n/a | Preview URLs differ per deploy and will not match; testing the deployed path needs a stable domain (owner decision) |
| R11 | Deployed production origin: on-device run with 0 cloud requests (43,107 ms), cloud run generateContent 200 (2,587 ms), App Check reCAPTCHA Enterprise exchangeToken 200 with no debug token, offline + Cloud only fails closed | `docs/submission/evidence/04-deployed-results.md` (owner's manual report, Chrome 157, 2026-11-28 ~03:40-03:58 WAT, `dpl_59zWMHaEzF53XX9mEBU27BhFwxCL`) | de3c3d0 (deployed code) | Owner-reported, not implementer-observed; one run each; no screenshots; 1 DevTools issue unexamined; **F1**: verifier accepted a present-but-non-supporting quote; **F2**: no offline fallback to a ready device model |
| R12 | Final gate at `95de753` | `docs/submission/evidence/verify-95de753.txt` (raw output, exit=0, 34 e2e passed, 0 vulnerabilities, 12 commits scanned) | 95de753 | — |
