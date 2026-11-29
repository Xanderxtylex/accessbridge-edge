# Production smoke: dpl_2HHiyAdKoPxoy975C9mnTKRB48Bn

Alias https://accessbridge-ai-rho.vercel.app, run 2026-11-29T02:48:14.135Z. Installed Chrome, dedicated test profile, Playwright (`npm run smoke:prod`). Metadata only.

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
| no debug-token console message | PASS | 0 |
| Cloud only: App Check refused the automated browser (403); app failed safely | PASS | exchange 403; generateContent 401; banner: The AI service rejected this app's App Check token, so no analysis was produced.. Cloud path NOT verified by this run: needs a human (non-automated) browser. |
| offline Cloud only offers 'Run on this device?' | PASS | device model ready |

DevTools issues (CDP Audits.issueAdded on page load): [{"code":"PerformanceIssue","kind":"performanceIssueDetails","performanceIssueType":"DocumentCookie"},{"code":"PerformanceIssue","kind":"performanceIssueDetails","performanceIssueType":"DocumentCookie"}]
