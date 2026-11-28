# Production smoke: dpl_9ekJPgUmaMyFXcin8y99V82hpcp3

Alias https://accessbridge-ai-rho.vercel.app, run 2026-11-28T08:52:12.914Z. Installed Chrome, dedicated test profile, Playwright (`npm run smoke:prod`). Metadata only.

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
| Cloud only produced a checklist | **FAIL** | error banner: The AI service rejected this app's App Check token, so no analysis was produced. |
| App Check token exchange 200 | **FAIL** | exchange statuses 403 |
| no debug-token console message | PASS | 0 |
| Cloud only shows the cloud badge | **FAIL** |  |
| generateContent returns 200 | **FAIL** | statuses 401 |
| offline Cloud only offers 'Run on this device?' | PASS | device model ready |
| offline Auto runs on this device (F2) | PASS | On this device (Chrome's built-in model) |
| offline: zero successful generateContent | PASS | statuses none |

DevTools issues (CDP Audits.issueAdded on page load): [{"code":"PerformanceIssue","kind":"performanceIssueDetails","performanceIssueType":"DocumentCookie"},{"code":"PerformanceIssue","kind":"performanceIssueDetails","performanceIssueType":"DocumentCookie"}]
