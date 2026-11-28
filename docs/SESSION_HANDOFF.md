# Session handoff

Update this at the end of every phase. A fresh session reads this first, then `CLAUDE.md`, the ledger and the evidence register. The owner's amendment of 28 Nov is in force:
- the product is **AccessBridge Edge**: global and English-first;
- owner checks are automated;
- Google-side provisioning is approved;
- offline-first;
- all platforms.

## Deadlines (WAT)
- Feature freeze: Sun 29 Nov 2026, 20:00
- Submission deadline: Mon 30 Nov 2026, 23:00
- Check the clock with `Get-Date` at the start of every phase.

## Deployments
| Role | Deployment ID | Notes |
|---|---|---|
| **Current production** (alias `accessbridge-ai-rho.vercel.app`) | `dpl_9ekJPgUmaMyFXcin8y99V82hpcp3` | Code `4f73106`: Phase 1 plus the negation and date rules. Deployed Sat 28 Nov, 09:26 WAT. Static smoke passed. The cloud-run smoke **failed at attempt 1 with no diagnosis** (see below) |
| **Rollback target** | `dpl_3RXsxZD5YLZZVAtsJRzmLWRRLbL9` | Code `b12d217` (Phase 1). Scripted checks were clean |
| Older | `dpl_59zWMHaEzF53XX9mEBU27BhFwxCL` | Code `de3c3d0`. Owner-verified (R11) |

Production env **names**: 5 × `NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY`. Unset: `NEXT_PUBLIC_APPCHECK_DEBUG`, `NEXT_PUBLIC_CLOUD_MODEL`. Never set `VERCEL_OIDC_TOKEN`. Server secrets are not yet in Vercel; they exist only in `.env.local` and will be added in Phase 5.

## Google-side provisioning (done 28 Nov, project `accessbridge-ai-d0776`)
- **Accounts:** the gcloud and firebase CLIs are logged in as the project owner's account. gcloud's project and the ADC quota project are set.
- **Firestore:** `(default)` database in `africa-south1`. `firestore.rules` denies all client access (deployed).
- **APIs:** enabled `firestore`, `apikeys`, `iam` and `firebaserules`. `generativelanguage` was already on.
- **`GEMINI_API_KEY`:** a key restricted to `generativelanguage.googleapis.com`, in `.env.local`.
- **Service account:** `accessbridge-edge-firestore@…`, holding `roles/datastore.user` only. Its key is base64-encoded as `FIREBASE_SERVICE_ACCOUNT_B64` in `.env.local`. The temporary key file was deleted.
- No billing was enabled, no project was created, and IAM was not changed beyond that service account.

## On-device test automation
- **Profile:** a dedicated test profile at `%LOCALAPPDATA%\AccessBridgeTestProfile`, launched by `scripts/ondevice/profile.mjs`. The model was downloaded through automation on 28 Nov (about 22 minutes); **no owner step was needed**.
- **Suites:** `npm run smoke:prod` (alias) and `npm run smoke:ondevice` (real model, re-check, `/dev/eval`). Both write metadata-only evidence to `docs/submission/evidence/`.

## State
- **Phase 1:** accepted by the owner. Negation fix done (`f19fcfb`).
- **Part 1:** the ambiguous-date rule is done (`4f73106`).
- **Phase 1 automated checks: in progress.** `smoke:ondevice` was running at 09:45 WAT.
- **Phase 2:** groundwork and UI are done but **not yet built or tested in a browser**. Commits: `6cfc7a9`, `e453748`.
  - Done: PWA, share target, local OCR and PDF, Basic mode, offline queue, input tabs, synthetic flyers and PDFs.
  - Next: run the e2e suites `tests/e2e/offline.spec.ts` and `inputs.spec.ts`, fix any failures, then run the gate and deploy.

## Open problems
- **smoke:prod attempt 1:** the cloud run showed no checklist within 60 seconds, and the cause was not captured. The test now records the error banner. Rerun it to decide between a real failure (roll back) and reCAPTCHA scoring the automated browser low.
- **DevTools issues:** CDP recorded 0 issues on page load in the test profile, and the owner's one issue is still unexamined. It may only appear in the owner's normal profile.
- **Lagoon City flyers:** the owner mentioned existing flyers, but none were in the repo. New synthetic flyers were generated.

## Next step
1. Record the Phase 1 live results and the eval, and set `DEFAULT_CHUNK_CAP` from the data.
2. Rerun the smoke:prod cloud check and diagnose it.
3. Run the Phase 2 e2e tests, run the gate, deploy, and run smoke:prod.
