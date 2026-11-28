# Session handoff

Update this at the end of every phase. A fresh session reads this first, then `CLAUDE.md`, the ledger and the evidence register.

## Deadlines (WAT)
- Feature freeze: Sun 29 Nov 2026, 20:00
- Submission deadline: Mon 30 Nov 2026, 23:00
- Check the clock with `Get-Date` at the start of every phase.

## Deployments
| Role | Deployment ID | Notes |
|---|---|---|
| Current production (alias `accessbridge-ai-rho.vercel.app`) | `dpl_59zWMHaEzF53XX9mEBU27BhFwxCL` | Code = `de3c3d0`. Live Firebase hybrid; smoke-verified by the owner on 28 Nov (R11) |
| Rollback target | `dpl_CrV9XcMhRFsFawemGxLdehzYGvc8` | Old sample-only page |

Production env **names** (values never recorded): 5 × `NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY`. Unset by design: `NEXT_PUBLIC_APPCHECK_DEBUG`, `NEXT_PUBLIC_CLOUD_MODEL`. Never set `VERCEL_OIDC_TOKEN`.

## State
- **Phase 0 (record the deployed smoke results): DONE.** See `docs/submission/evidence/04-deployed-results.md`. All four checks passed and there was no rollback.
- **Phase 1 (hybrid quality): next.** Scope, from the owner brief:
  - extract core logic into `src/core`;
  - chunked on-device extraction, with chunk offsets mapped back to the full notice;
  - "Re-check missing items in the cloud", which sends only the chunks with gaps;
  - a privacy notice before anything is sent;
  - a dev-only eval route;
  - **F1**: a check that each quote supports its step, a check on "Applies if" conditions, and a relevance filter for follow-up questions;
  - **F2**: when offline, fall back to the on-device model if it is ready.

## Blocked / waiting on owner
- **Lost-wallet notice:** the original text isn't in the repo. A synthetic analogue will be used for the F1 regression fixture unless the owner provides the exact text and says it may be committed.
- **DevTools issue:** the one issue on the deployed page is unexamined.

## Next step
Phase 1, starting with the behaviour-neutral move into `src/core` (tests green before and after), then F1.
