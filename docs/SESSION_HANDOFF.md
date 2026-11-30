# Session handoff

## P0 CHECKER FIX DEPLOYED (30 Nov, 15:56 WAT; owner-approved exception to the freeze)
- **Gap:** an exemption for some people was turned into a blanket "do not pay" and marked Found.
- **Fix:** `ecd89ec`. New `restrictions()`, `keepsRestriction()` and `exemptionAsBlanket()` in `src/core/support.ts`; the rule is in `verify.ts`; new issue code `CONDITION_OMITTED`.
- **Fixtures:** `dropped-condition-*`, `kept-condition-*`.
- **Gate:** `verify-ecd89ec.txt`, exit 0, 271 unit, 83 e2e.
- **Production:** `dpl_EaqBU2rHwaMzVX1qLMZguX7SraGD`. **Rollback:** `dpl_2LhFNVrAb123RczfRy48RtqrqVi7`. smoke:prod 4/4. The on-device re-run is in `evidence/recheck-a1-dpl_EaqBU….json`.

## P0 FIX DEPLOYED (30 Nov, 14:28 WAT; owner-approved exception to the freeze)
- **Bug:** Read all aloud said "No speech voice" in Chrome and Edge on Windows. `getVoices()` returns [] until `voiceschanged` fires (owner's Chrome 158: 0 at first, 22 after the event).
- **Fix:** `3c31c1c`, `src/app/_components/speech.ts`. It waits for `voiceschanged` (2 s), nudges on the first gesture, and falls back to any voice. Unit tests are in `tests/unit/speech.test.ts`.
- **Gate:** `verify-3c31c1c.txt`, exit 0, 268 unit, 83 e2e.
- **Production:** `dpl_2LhFNVrAb123RczfRy48RtqrqVi7`. **Rollback:** `dpl_GFwTASnhxCHvg2NbLV1S4wy3AbGH`. smoke:prod 4/4.
- **Verified in the owner's normal Chrome:** the reader showed "Reading: Summary" and `speechSynthesis.speaking` was true after a real key press. The owner's S7 recording captured the speech.
- **Final video:** `artifacts/video/final/accessbridge-edge-demo-gemini.mp4` (2:50.4, S7 restored) with `captions.srt`.

## SUBMISSION PACK SESSION (30 Nov 2026, 00:00 to 13:10 WAT; paused about 12 h on a usage limit)
- **No product code or deploy changes.** Production is still `dpl_GFwTASnhxCHvg2NbLV1S4wy3AbGH`.
- **Part A, done (`76fe1ca`):** `docs/submission/devpost-final.md` holds the owner's text word for word plus an "Owner check" list. The README top is rewritten. Offline timing is corrected in docs/06 and the README (standalone re-runs: 1.9–2.0 s, `lowend-offline-basic-standalone-2026-11-29.json`).
- **Part B, done:** `docs/submission/demo-pack.md` has the trial results. The slides are `artifacts/video/{architecture,numbers}-1080p.png`.
- **Part C, in progress.** Scripts are in `artifacts/video/scripts/`. The build is `python artifacts/video/scripts/build.py <vo-dir> <name>`. Media is git-ignored in `artifacts/video/{raw,work,final}`.
  - Done: take A1 (S4, S5 highlight, S6), take B (S5 date warning), S3 pan, both voiceovers (Gemini `gemini-3.8-flash-tts` voice Sulafat; Windows Zira).
  - **Video done (30 Nov, about 14:00 WAT):** `artifacts/video/final/accessbridge-edge-demo-gemini.mp4` (2:35.9) and `-windows-zira.mp4` (2:39.3), plus `captions*.srt` and `edl-*.json`. S7 was dropped (no speech voice on this PC). S8 was retaken with `s8-flyer.png`. S9 is from the owner's Edge run, which is also a human cloud check on the submitted build (`evidence/cloud-human-check-2026-11-30.md`).
  - **Owner next:** choose a voice, upload to YouTube, fill in Devpost, and test Read all aloud on another device.
  - **Pitfalls:** gdigrab records the whole desktop, so the owner must not use the PC during takes. Off-screen and headless captures tore. Automated Chrome has no speech voices. Never launch Chrome with `ignoreDefaultArgs: true` (no `--user-data-dir`): it opens in the owner's own session.


Written Sat 28 Nov 2026, 14:07 WAT. A fresh session reads this first, then `CLAUDE.md`, `docs/engineering/IMPLEMENTATION_LEDGER.md` and `docs/engineering/EVIDENCE_REGISTER.md`.

## RELEASE DONE: tag `v1.0-submission` (Sun 29 Nov, about 19:20 WAT)
- **Production:** `dpl_GFwTASnhxCHvg2NbLV1S4wy3AbGH`. **Rollback:** `dpl_4j5Mhm6pdaLV1dw3rWYd7Br3ZiK4` (the freeze build, the same code).
- **Released:** LICENSE (© 2026 Abdulkareem Abdulfatai Folarin) and NOTICE, the README for judges, docs 00–07, `docs/submission/devpost-draft.md`, and `docs/submission/gh-commands.md`.
- **Secret scan:** clean in the working tree and all 67 commits.
- **Owner to do:**
  - Run the gh commands (the repo is not on GitHub yet; there is no remote).
  - Record the video.
  - Do the manual checks in the final report.
  - Submit on Devpost before **Mon 30 Nov, 23:00 WAT**.

## FEATURE FREEZE: tag `v1.0-freeze` at `fa28244` (Sun 29 Nov, about 19:10 WAT). No features after this.
- **Revised plan from the owner:** the PC was set never to sleep on the charger. The 4–6 h "hangs" were the PC sleeping.
- **Done since the polish build:**
  - Cuts: native Android/iOS and WhatsApp are marked Planned.
  - Polish (copy and CSS).
  - Voice-lite: reader bar, Alt+Shift shortcuts listed under Help.
  - Ask about this notice.
- **Next, release only (brief section K):**
  - LICENSE Apache-2.0 (© Abdulkareem Abdulfatai Folarin, 2026).
  - README "Try it in 60 seconds" and docs 00–07.
  - Secret scan of the working tree and full history. STOP if a real secret is found.
  - `docs/submission/devpost-draft.md`.
  - `gh` commands for the owner.
  - Final deploy, smoke:prod, tag `v1.0-submission`.

## Sun 29 Nov: UI overhaul and P0 reliability (brief "Premium, calm UI")
- **Usage limits:** none hit since 04:15. The large gaps (04:15→11:23, 12:05→18:19) came from long stalled runs, possibly while the PC was asleep: Playwright timers overran by hours. Check `Get-Date` on resume.
- **P0 (`ca43525`, `4b095ae`):** progressive sentence results; Cancel keeps finished steps; 60 s watchdog (reset the session once, then stop and offer cloud or basic reading); tighter candidate selection; batching method built but **not measured** (the eval runs failed or hung), so **not adopted**.
- **UI (`117eca0` … `a3d63ca`):** `/` landing, `/app` workspace, `/how-we-check`, `src/app/tokens.css`, `src/app/copy.ts`, `src/app/_ui/ui.tsx`. The manifest `start_url` and the share target now point to `/app`. The service worker is v3 and caches per path.
- **Guards:**
  - `npm run ui:guards` (static, in the gate).
  - `tests/e2e/guards.spec.ts` (browser; each guard proven by an injected violation).
  - `UI_AUDIT=before|after` runs `tests/e2e/ui-audit.spec.ts`.
  - `SCREENSHOTS=1` runs `tests/e2e/screenshots.spec.ts`. The gallery checklist is the labelled sample, never a test double.
- **Evidence:** `artifacts/ui-audit/{before,after,compare}/`, `docs/ui-review.md`, register R22–R23.
- **Deployed** `dpl_BjzcF9Eq97qFWsh9LMZpSpkwC7J3` (`a3d63ca`, 12:01). smoke:prod 4/4 PASS at 18:20. Rollback: `dpl_2HHiyAdKoPxoy975C9mnTKRB48Bn`.
- **Uncommitted at 18:25:** a copy fix (no doubled "Only if" chip). It needs gate + deploy.
- **Testing pitfall:** when a live suite dies, kill test-profile Chrome (command line contains `AccessBridgeTestProfile`) and delete the profile `lockfile` before re-running.

## Progress log (session from 14:09 WAT, brief "A–E")
- **A. Sentence mode (code, unit-tested, NOT deployed):**
  - `src/core/sentences.ts` picks candidate sentences by code, builds the per-sentence prompt and schema `{isStep, action, condition}`, and builds each step (the quote is the sentence; values, kind and mandatory come from the sentence).
  - `analyseBySentence` / `analyseWithMethod` and `Unturned` ("Sentences not turned into steps") are in `src/workflow/analyse.ts`.
  - The provider's `analyseSentence` uses one cached model per kind and mode.
  - UI: an "On-device method" select (sentence / in parts); Results lists the unturned sentences.
  - Tests: `tests/unit/sentences.test.ts`. Every hand label of the 4 eval notices lies inside a candidate sentence.
  - `DEFAULT_DEVICE_METHOD` is provisionally `sentence`, pending eval B.
- Owner cloud check recorded as **R18** in the evidence register (14:31 WAT, Cloud only, badge "In the cloud … · 6,329 ms").
- **B. Eval done** (14:18–14:50 WAT, at `6019eba`). Results are in `docs/submission/evidence/05-on-device-eval.md` and `eval-2026-11-28.json`.
  - Recall: sentence mode 20/20, chunk600 8/20, single 4/20 (with 1 timeout). Cloud requests: 0 in every run.
  - **Default = sentence mode.**
- **Owner additions (14:31), in progress:**
  1. Multi-action sentences: up to 3 actions per sentence. Fixture `multi-action-same-quote.json` is written.
  2. Relative dates: `src/core/relative.ts` and `tests/unit/relative.test.ts` are written, plus 3 fixtures. They still need wiring into `verify.ts` (`DATE_RELATIVE` warning, `RELATIVE_TO_EVENT` info that sets the condition) and into `facts.ts` (`relative_date` facts).
- **Uncommitted, part of D:**
  - `scripts/copy-assets.mjs` now copies only the LSTM `.wasm.js` cores.
  - `scripts/js-budget.mjs` exists but is not yet wired in as `postbuild`.
  - Still to do: remove `preloadOcr()` on page load (`AccessBridgeApp.tsx` ~line 102).
- Limit hit 14:50 → resumed 22:11 WAT.
- **Done after resume (all committed):**
  - Multi-action (`10d9d0b`).
  - Relative dates wired into `verify-1.4.0` and Basic mode (`6b9c9f3`).
  - **C** cloud fallback (`dc0fbe4`).
  - **D**:
    - JS budget postbuild gate, which skips on Vercel; the local gate enforces it.
    - OCR/PDF load only on use, plus "Download offline reading (8.2 MB)".
    - Only the LSTM cores are shipped.
    - Lazy analysis code, warmed when the page is idle for offline use.
    - Lighthouse 79 → 81–85, so the **90 target is not met**. See `docs/submission/evidence/06-performance.md`.
  - **E**: gate green at `d8f34f2`, deployed `dpl_97nh…`, smoke:prod run. smoke:ondevice was running at 23:07.
- **Known issue (new):** on-device sentence-mode latency varies a lot between runs on this PC (the hostel notice took 274 s, 3.3 min, and more than 7 min). Progress ("Checked sentence n of N") and Cancel are shown.

- **Phase 3 done (Sun 03:40 WAT):**
  - Hero and how-it-works.
  - "Try a sample WhatsApp flyer".
  - "Where it runs" platform cards. Update a card's status ONLY when that platform is built and tested.
  - Screenshots `artifacts/screenshots/0{1..4}-*-{1440,390}.png`.
- **On-device reliability** (`docs/submission/evidence/ondevice-dpl_97nh-summary.md`):
  - Runs that complete find many steps.
  - Later runs in the same launch are often very slow, and one run hung (overnight, PC possibly locked).
  - Cause not isolated; needs the owner's manual run.
- **Next:** Phase 4 (voice-first), then Phase 6 (Android), Phase 5 (WhatsApp), Phase 6b (iOS). Phase 7 starts Sun 20:00 regardless.

## Rules in force
The owner's brief (phases 0–7) and the **amendment of 28 Nov** both apply.
- The product is now **AccessBridge Edge**: global and English-only at launch.
- Owner checks are automated. Ask the owner only for things that need their identity, accounts, devices or billing, or the listed approvals.
- Google-side provisioning is approved.
- Offline-first (PWA, offline basic mode, offline queue with re-consent).
- All platforms: PWA everywhere, Android native in Phase 6, and iOS in Phase 6b only if time allows.
- **Not approved:** making the repo public, rewriting history, paid plans or billing, deleting things, DNS, or any Devpost/YouTube/DSN action.

## Deadlines (WAT)
- Feature freeze: **Sun 29 Nov 2026, 20:00**
- Submission deadline: **Mon 30 Nov 2026, 23:00**
- Check the clock with `Get-Date` at the start of every phase.

## Git
- **HEAD:** the commit that adds this file. The previous commit is `f7e3c14`.
- **Branch:** `main`.
- **Committed in the same commit as this file** (until now uncommitted):
  - `src/ai/firebase.ts`: the on-device request timeout is raised from 60 s to 180 s (`DEVICE_TIMEOUT_MS`). It is **not deployed**.
  - `tests/live/prod.spec.ts`: a cloud run blocked by App Check in automation is recorded as `BLOCKED_IN_AUTOMATION`, never as a pass. The test asserts on failed checks.
  - `tests/live/ondevice.spec.ts`: the re-check test handles the App Check block, and the `afterAll` skips writing when there are no runs.
  - Evidence files: `smoke-dpl_9ekJ…{json,md}` and `ondevice-2026-11-28.run1.{json,md}`.

## Deployments
| Role | Deployment ID | Code | Notes |
|---|---|---|---|
| **Current production (SUBMISSION)** (alias `accessbridge-ai-rho.vercel.app`) | `dpl_GFwTASnhxCHvg2NbLV1S4wy3AbGH` | `02ee735` | v1.0-submission (docs only after the freeze). Gate `verify-02ee735.txt` exit 0 (262 unit, 83 e2e, 67 commits scanned). smoke:prod 4/4 (19:17). Lighthouse / 78, /app 73 |
| Freeze build | `dpl_4j5Mhm6pdaLV1dw3rWYd7Br3ZiK4` | `fa28244` | v1.0-freeze: UI, P0 reliability, cuts, polish, voice-lite, Ask. Gate `verify-fa28244.txt` exit 0. smoke:prod 4/4 PASS (29 Nov 19:10) |
| **Rollback target** | `dpl_Fs5q7tpPFP3gkMMvuUsSVtF3rVBy` | `024d384` | Polish build, smoke 4/4 |
| Older | `dpl_BjzcF9Eq97qFWsh9LMZpSpkwC7J3` | `a3d63ca` | UI overhaul |
| Older | `dpl_2HHiyAdKoPxoy975C9mnTKRB48Bn` | `02544d3` | Phase 3 UI (hero, flyer action, platform cards) + a11y focus fix. Deployed Sun 03:40 WAT. Gate `verify-02544d3.txt` exit 0 (245 unit, 63 e2e). smoke:prod static PASS, cloud blocked in automation, offline Auto hostel timed out at 420 s (known latency issue). Lighthouse alias 80–85 |
| Older | `dpl_97nhwKtryBxd3qQgstuqWKhzCfiW` | `5150a6b` | A–E: sentence mode (default), multi-action, relative dates, Gemini fallback, 180 s device timeout, perf budget, lazy OCR/PDF, Phase 2 UI. Deployed 22:49 WAT. Gate `verify-d8f34f2.txt` exit 0. smoke:prod: static PASS; cloud **blocked in automation**; offline Auto on the real model PASS once (3.3 min), timed out once at sentence 9/13 (420 s) |
| Older | `dpl_9ekJPgUmaMyFXcin8y99V82hpcp3` | `4f73106` | Phase 1 + negation + ambiguous dates. Owner human cloud check 14:31 WAT (R18) |
| Older | `dpl_3RXsxZD5YLZZVAtsJRzmLWRRLbL9` | `b12d217` | Phase 1 |
| Older | `dpl_59zWMHaEzF53XX9mEBU27BhFwxCL` | `de3c3d0` | Owner-verified by hand (R11) |
| Oldest | `dpl_CrV9XcMhRFsFawemGxLdehzYGvc8` | — | Sample-only page |

**Production env names**, recorded here without values:
- Set: 5 × `NEXT_PUBLIC_FIREBASE_*` and `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY`.
- Unset by design: `NEXT_PUBLIC_APPCHECK_DEBUG` and `NEXT_PUBLIC_CLOUD_MODEL`.
- Never set `VERCEL_OIDC_TOKEN`.
- Server secrets (`GEMINI_API_KEY`, `FIREBASE_SERVICE_ACCOUNT_B64`) are in `.env.local` only. They are **not** in Vercel yet; that happens in Phase 5, in Production, marked sensitive.

**After every production deploy:**
1. `npm run verify`
2. `npx vercel deploy --prod --yes`
3. `npx vercel inspect accessbridge-ai-rho.vercel.app`
4. `npm run smoke:prod`

Rollback is pre-authorised on any real failure.

## Google-side provisioning (done 28 Nov, project `accessbridge-ai-d0776`)
- gcloud is at `%LOCALAPPDATA%\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd` (not on PATH).
- gcloud and firebase are logged in as the project owner's account. The gcloud project and the ADC quota project are set.
- Firestore `(default)` database in `africa-south1`. `firestore.rules` denies all client access and is deployed via `firebase.json`.
- APIs enabled: firestore, apikeys, iam and firebaserules. generativelanguage was already enabled.
- `GEMINI_API_KEY`: restricted to `generativelanguage.googleapis.com`.
- Service account `accessbridge-edge-firestore@accessbridge-ai-d0776.iam.gserviceaccount.com`: `roles/datastore.user` only, with one key, stored base64 as `FIREBASE_SERVICE_ACCOUNT_B64` in `.env.local`. The temporary key file is deleted.
- No billing, no new projects, and no other IAM changes.

## On-device test automation
- **Dedicated profile:** `%LOCALAPPDATA%\AccessBridgeTestProfile`, i.e. `C:\Users\Xerxes\AppData\Local\AccessBridgeTestProfile`.
  - Launched only by `scripts/ondevice/profile.mjs`, with installed Chrome (`channel: "chrome"`), headed.
  - The launcher refuses the normal Chrome profile.
- **Model:** Chrome 157's built-in model was downloaded **by automation** (`npm run ondevice:prepare`, about 22 minutes on 28 Nov). It now reports `available`. **No owner step was needed.**
- **Playwright switch changes**, needed for the model download and use:
  - `ignoreDefaultArgs`: `--disable-component-update`, `--disable-background-networking`, `--disable-field-trial-config` and `--disable-features`.
  - Then passes its own `--disable-features` list: Playwright's list **minus `OptimizationHints`**.
  - Whether all four removals are necessary has not been isolated.
- **Suites:**
  - `npm run smoke:prod` runs `tests/live/prod.spec.ts` against the alias and writes `docs/submission/evidence/smoke-<deploymentId>.{json,md}`.
  - `npm run smoke:ondevice` runs `tests/live/ondevice.spec.ts`: real-model runs on the alias, the re-check, and `/dev/eval` on a local dev server (port 3300).
  - Use `--grep` to run parts.
- **Only one Chrome instance per profile:** never run two live suites at once.
- **Avoid concurrent CPU-heavy work** (builds, e2e) during latency measurements.

## Phase order
1. ~~Phase 0~~ done.
2. ~~Phase 1~~ accepted by the owner. Negation fix done.
3. **Now:** finish the automated Phase 1 checks and the eval, then set `DEFAULT_CHUNK_CAP` from the data.
4. **Phase 2** (web multimodal) together with amendment Part 1 (Edge naming, international samples) and Part 3 (offline-first). Then the gate, deploy and smoke:prod.
5. **Phase 3:** product UI and the 10-second judge story. Hero, a "Try a WhatsApp flyer" action, the platform matrix, and screenshots at 1440 and 390 px in `artifacts/screenshots/`.
6. **Phase 4:** voice-first. speechSynthesis controls, grounded Q&A, `.ics` export. Probe `SpeechRecognition` `processLocally` and `available()` before using voice commands. **Multilingual is out of scope** (roadmap only).
7. **Phase 5:** WhatsApp, a global cloud channel. Test against fixtures until the owner's Meta values exist, then configure the webhook via the Graph API where possible.
8. **Phase 6:** Android native.
   - Owner devices: OnePlus 15, Galaxy S21 Ultra, Vivo Y17S. Check each against the official Gemini Nano / AICore list.
   - Deliver a debug APK.
   - **Phase 6b:** iOS on GitHub Actions macOS runners, only if time allows before the freeze.
9. **Phase 7** (from Sun 20:00, no features): licence, README, docs 00–07, history secret scan, Devpost draft, `gh` commands for the owner, and the P0 checklist.

At the end of every phase:
- commit;
- update this file;
- deploy if the phase touched the web app and is green;
- write the phase report.

## Phase 2: committed but NOT yet fully tested or deployed
Commits `6cfc7a9`, `e453748` and `6303dff`. The production build compiles (routes `/`, `/_not-found`, `/manifest.webmanifest`).
- **PWA:**
  - `src/app/manifest.ts`: standalone display, icons including maskable and `apple-touch-icon`, and a `share_target` for image, PDF and text.
  - `public/sw.js`: same-origin only. Pages are network-first and static, OCR and pdf.js files are cache-first. `POST /share-target` is stored in cache `ab-edge-shared`.
  - Registered by `src/app/_components/ServiceWorker.tsx` in production only.
- **Self-hosted engines:**
  - `scripts/copy-assets.mjs` (runs as `prebuild`/`predev`) copies the tesseract.js 7 worker, core and English data to `public/ocr/`, and the pdf.js worker to `public/pdfjs/`. Both folders are git-ignored.
  - `src/ai/ocr.ts` and `src/ai/pdf.ts`.
- **Code modules:**
  - `src/core/facts.ts`: Basic mode facts.
  - `src/core/router.ts`: `routeMedia()` and `basicModeApplies()`.
  - `src/ai/firebase.ts`: `transcribeMedia()`. Images go on-device or to the cloud; audio goes to the cloud only.
  - `src/ai/capability.ts`: `probeDeviceImageInput()`.
  - `src/ai/queue.ts`: the IndexedDB offline queue.
- **UI** (`src/app/_components/`):
  - `InputPanel.tsx`: ARIA tabs Text/Image/PDF/Voice. Image covers upload, camera, paste and drop; Voice covers record and upload.
  - `BasicMode.tsx`.
  - `speech.ts`: prefers local voices.
  - `AccessBridgeApp.tsx`, rewritten:
    - media routing, and where each text came from;
    - Basic mode, the offline queue and the offline banner;
    - share-target pickup;
    - a Basic mode button.
- **Samples** (synthetic): `public/samples/` holds Lagoon City University flyers (`scripts/make-sample-flyers.mjs`), a Northgate council text PDF and a scanned PDF (`scripts/make-sample-pdfs.mjs`).
- **e2e tests:** `tests/e2e/offline.spec.ts` and `tests/e2e/inputs.spec.ts`. Last run at about 13:55 on desktop only: **6 passed, 1 failed**.
  - The failure is `offline.spec.ts` "offline basic mode on an image". After going offline and reloading, local OCR produced no "Where this text came from" region within 90 s.
  - The online image OCR test passes, so the likely cause is that the OCR engine files are not cached by the service worker before going offline. `preloadOcr()` runs only in production, and the worker's core and lang fetches may not go through the service worker. **Investigate next.**
- **Not yet done in Phase 2:**
  - run the full gate (`npm run verify`), then deploy and run smoke:prod;
  - the WebKit and mobile-viewport e2e runs (Part 4);
  - international text samples in sample mode;
  - the "Offline" row in the README routing table and platform matrix.

## Open issues
1. **Cloud path cannot be verified by automation.** In the automated test profile, App Check's `exchangeRecaptchaEnterpriseToken` returns **403** (reCAPTCHA Enterprise scores the WebDriver/CDP browser as a bot). `generateContent` then returns 401, and the app correctly shows "The AI service rejected this app's App Check token".
   - **Decision:** no rollback, because the code is unchanged since the owner's manual 200 this morning and it's environment-caused.
   - **Decision:** no bot-detection evasion.
   - **Needs a human browser run:** about 30 s for the owner on the alias (Live AI → Cloud only → Analyse → report the badge). This was asked; no answer yet.
   - Not verified live, for the same reason: "Re-check missing items in the cloud" and the Mixed label (unit and e2e tested only).
2. **Eval results lost.** The `/dev/eval` run took more than 55 minutes (about 10 of 16 runs, roughly 5 minutes each). The test timed out and the page snapshot did not keep the table.
   - **Fix before rerunning:** make `tests/live/ondevice.spec.ts` write `eval-<date>.json` after every new row, by polling the `<pre>` JSON.
   - Reduce the matrix (for example the 2 long notices × single/600/900, plus the short notices single only).
   - `docs/submission/evidence/05-on-device-eval.md` still has **no numbers**. `DEFAULT_CHUNK_CAP` stays at a provisional 600.
3. **On-device recall is low:** 1 to 2 steps per notice. Measured with the real model on the alias (`ondevice-2026-11-28.run1.md`):

   | Notice | Mode | Result |
   |---|---|---|
   | Registration | Auto | 2 steps, 65 s |
   | Registration | device-only | TIMEOUT at 2 × 60 s |
   | Hostel | Auto | 2 steps, 142 s |
   | Wallet | Auto | 1 step, 29 s |
   | Contradictory | Auto | 2 steps, 41 s |

   Every run made 0 `generateContent` requests.
4. **The 180 s device timeout is committed but not deployed.** Production still uses 60 s per on-device request.
5. **DevTools issue identified via CDP on the alias:** 2 × `PerformanceIssue` of type `DocumentCookie` (a script reads `document.cookie`). Informational.
6. **Bash tool pitfall:** heredoc and `python -c` edits mangle backslash escapes such as `\b` and `\x1b`. Use the Write or Edit tools, or a script file created with Write, for any code containing backslashes.
7. **Lagoon City flyers:** the owner's original Lagoon City flyers were not in the repo. New synthetic ones were generated.
