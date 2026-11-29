# Production smoke: unknown

Alias https://accessbridge-ai-rho.vercel.app, run 2026-11-29T17:18:50.124Z. Installed Chrome, dedicated test profile, Playwright (`npm run smoke:prod`). Metadata only.

| Check | Result | Detail |
|---|---|---|
| / returns 200 | PASS | 200 |
| /app returns 200 | PASS | 200 |
| /how-we-check returns 200 | PASS | 200 |
| /dev/hybrid returns 404 | PASS | 404 |
| /dev/eval returns 404 | PASS | 404 |
| no sourceMappingURL in served JS | PASS | 11 JS files |
| .map requests blocked | PASS | statuses 403 |
| exactly one AIza string, equal to NEXT_PUBLIC_FIREBASE_API_KEY | PASS | distinct=1, matchesEnv=true |
| no debug-token string | PASS | searched all served JS + HTML |

DevTools issues (CDP Audits.issueAdded on page load): []
