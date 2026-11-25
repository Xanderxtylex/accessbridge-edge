# AccessBridge AI — repo contract
Evidence-verified notice→checklist app for blind/low-vision students. Next.js 16, strict TS, Firebase AI Logic (hybrid), Vitest, Playwright+axe.
- Read `node_modules/next/dist/docs/` before using Next APIs (see AGENTS.md). Decisions: `docs/decisions/`. Status: `docs/engineering/IMPLEMENTATION_LEDGER.md`.
- AI output is untrusted. Only `src/domain/verify.ts` assigns evidence status. Never add a model-settable "verified" field.
- Inference origin comes from `response.inferenceSource`; sample mode must stay labelled. Never fake local inference.
- Never commit secrets/.env; never store notice text. No claims of tests/deployments/user studies without evidence.
- Gate before commit: `npm run typecheck && npm run lint && npm test && npm run build && npx playwright test`.
- `.research/` is a git-ignored archive of the research packages; read only what the task needs.

Engineering reviews and release decisions follow docs/engineering/REVIEW_CONTRACT.md. Apply at major milestones, security-critical changes and before deployment or submission. Do not claim completion without reproducible evidence.
