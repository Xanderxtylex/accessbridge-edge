# Production smoke: dpl_9ekJPgUmaMyFXcin8y99V82hpcp3 (attempt 1; deployment id filled in afterwards from vercel inspect)

Alias https://accessbridge-ai-rho.vercel.app, run 2026-11-28T08:40:50.988Z. Installed Chrome, dedicated test profile, Playwright (`npm run smoke:prod`). Metadata only.

| Check | Result | Detail |
|---|---|---|
| / returns 200 | PASS | 200 |
| /dev/hybrid returns 404 | PASS | 404 |
| /dev/eval returns 404 | PASS | 404 |
| no sourceMappingURL in served JS | PASS | 8 JS files |
| .map requests blocked | PASS | statuses 403 |
| exactly one AIza string, equal to NEXT_PUBLIC_FIREBASE_API_KEY | PASS | distinct=1, matchesEnv=true |
| no debug-token string | PASS | searched all served JS + HTML |
| DevTools issues read | PASS | 2 issue(s): PerformanceIssue, PerformanceIssue |

DevTools issues (CDP Audits.issueAdded on page load): [{"code":"PerformanceIssue","kind":"performanceIssueDetails","performanceIssueType":"DocumentCookie"},{"code":"PerformanceIssue","kind":"performanceIssueDetails","performanceIssueType":"DocumentCookie"}]
