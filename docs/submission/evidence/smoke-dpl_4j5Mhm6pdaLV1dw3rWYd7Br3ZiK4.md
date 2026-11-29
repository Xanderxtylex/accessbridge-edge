# Production smoke: dpl_4j5Mhm6pdaLV1dw3rWYd7Br3ZiK4

Alias https://accessbridge-ai-rho.vercel.app, run 2026-11-29T18:09:04.291Z. Installed Chrome, dedicated test profile, Playwright (`npm run smoke:prod`). Metadata only.

| Check | Result | Detail |
|---|---|---|
| / returns 200 | PASS | 200 |
| /app returns 200 | PASS | 200 |
| /how-we-check returns 200 | PASS | 200 |
| /dev/hybrid returns 404 | PASS | 404 |
| /dev/eval returns 404 | PASS | 404 |
| no sourceMappingURL in served JS | PASS | 13 JS files |
| .map requests blocked | PASS | statuses 403 |
| exactly one AIza string, equal to NEXT_PUBLIC_FIREBASE_API_KEY | PASS | distinct=1, matchesEnv=true |
| no debug-token string | PASS | searched all served JS + HTML |
| DevTools issues read | PASS | 2 issue(s): PerformanceIssue, PerformanceIssue |
| no debug-token console message | PASS | 0 |
| Cloud only: App Check refused the automated browser (403); app failed safely | PASS | exchange 403; generateContent 401; banner: The AI service rejected this app's App Check token, so no analysis was produced.. Cloud path NOT verified by this run: needs a human (non-automated) browser. |
| offline Cloud offers 'Use this device instead?' | PASS | device model ready |
| offline Automatic makes steps on this device (F2), shown as they arrive | PASS | On this device |
| offline: zero successful generateContent | PASS | statuses none |

DevTools issues (CDP Audits.issueAdded on page load): [{"code":"PerformanceIssue","kind":"performanceIssueDetails","performanceIssueType":"DocumentCookie"},{"code":"PerformanceIssue","kind":"performanceIssueDetails","performanceIssueType":"DocumentCookie"}]
