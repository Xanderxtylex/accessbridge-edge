# Session handoff

Update this at the end of every phase. A fresh session reads this first, then `CLAUDE.md`, the ledger and the evidence register.

## Deadlines (WAT)
- Feature freeze: Sun 29 Nov 2026, 20:00
- Submission deadline: Mon 30 Nov 2026, 23:00
- Check the clock with `Get-Date` at the start of every phase.

## Deployments
| Role | Deployment ID | Notes |
|---|---|---|
| **Current production** (alias `accessbridge-ai-rho.vercel.app`) | `dpl_3RXsxZD5YLZZVAtsJRzmLWRRLbL9` | Code `b12d217` (Phase 1). Deployed Sat 28 Nov, 04:31 WAT. Scripted checks clean (R13); owner UI check pending |
| **Rollback target** | `dpl_59zWMHaEzF53XX9mEBU27BhFwxCL` | Code `de3c3d0`. Owner smoke-verified on 28 Nov (R11) |
| Older fallback | `dpl_CrV9XcMhRFsFawemGxLdehzYGvc8` | Sample-only page |

Production env **names** (values never recorded): 5 × `NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY`. Unset by design: `NEXT_PUBLIC_APPCHECK_DEBUG`, `NEXT_PUBLIC_CLOUD_MODEL`. Never set `VERCEL_OIDC_TOKEN`.

How to run the scripted alias checks:
- `node <scratchpad>/alias-check.mjs <url> <sha256-of-public-key>`. The script is not in the repo: recreate it from R13's list (status codes, `.map` 403, one key, no debug markers).
- `SMOKE_URL=<url> SMOKE_EXPECT_LIVE=1 npm run test:smoke`

## State
- **Phase 0: DONE** (`1164bd4`). Deployed smoke results are in `evidence/04-deployed-results.md`.
- **Phase 1 (hybrid quality): code DONE and deployed. Waiting on the owner** for two things:
  1. the F2 offline check on the alias;
  2. an `/dev/eval` run on localhost, which produces the numbers for `05-on-device-eval.md` and the chunk-cap choice.
- Phase 1 commits:
  - `5e23093`: `src/domain` moved to `src/core`, no behaviour change.
  - `a984a61`: F1. The quote-support check, condition check and follow-up relevance filter, plus the conformance fixtures.
  - `27ecf7d`: router, chunker, merge, gap re-check and per-step origin.
  - `a656bf8`: the UI (processing choice, disclosure, F2 offline offer, cloud re-check) and the adapter guards.
  - `b12d217`: the dev eval route and `docs/01-system-architecture.md`.

## Decisions made this phase
- **Consent before cloud.** `PREFER_ON_DEVICE` falls back to the cloud silently (SDK 13.4.0), so it is used only after the user ticks "send … without asking again". Otherwise the app uses `ONLY_ON_DEVICE`, and the cloud path needs a confirmation.
- **Device-only guard.** With no `LanguageModel` global, the SDK sends `ONLY_ON_DEVICE` requests to the cloud. The adapter refuses such requests itself.
- **Device-only errors are labelled as device errors.** Previously a `QuotaExceededError` read as cloud quota.
- **Thresholds.** The F1 thresholds are 0.5 for quote support and 0.75 for conditions. They were measured on the fixtures only.
- **Chunk cap.** 600 characters, provisional until the eval has been run.

## Blocked / waiting on owner
- The owner results for the Phase 1 checks (steps below).
- **Lost-wallet notice:** the original text isn't in the repo; a synthetic analogue is used instead.
- **DevTools issue:** the one issue on the deployed page is still unexamined.

## Next step
1. Record the owner's results. If any check fails, roll back to `dpl_59zW…`.
2. Fill in `05-on-device-eval.md` from the owner's JSON, and set `DEFAULT_CHUNK_CAP` from the data.
3. Start Phase 2 (multimodal web input). Rule 5 confirmations come first: image input on the web hybrid path (the SDK's Chrome adapter lists `image/jpeg` and `image/png`), audio and PDF on the cloud path, pdf.js, and the Web Share Target.

## Owner steps (Phase 1 check)
A. **On the alias** (normal Chrome profile). Open https://accessbridge-ai-rho.vercel.app and choose Live AI.
1. **Auto, online.** The "What will happen" box should say the notice stays on this device. Load any notice and click Analyse. Note the badge, the per-step "Produced on this device" labels, and whether "Re-check missing items in the cloud" appears, with its part and character counts.
2. **Re-check, if shown.** Click it. Note the badge (which should be "Mixed: …" if cloud steps were added) and the DevTools Network `generateContent` status.
3. **F2, Auto offline.** Open DevTools, set Network to Offline, choose Auto and click Analyse. It should run on this device, the badge should say on-device, and there should be 0 `generateContent` requests.
4. **F2, Cloud only offline.** Still offline, choose Cloud only and click Analyse. You should see the heading "Run on this device?". Press Tab to reach "Run on this device", press Enter, and note the badge.

B. **Eval on localhost.** Run `npm run dev`, open http://localhost:3000/dev/eval and click "Run selected". The run takes several minutes and uses on-device configurations only by default. When it finishes, click "Copy results (JSON)" and paste the JSON back.
