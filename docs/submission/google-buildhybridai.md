# Google #BuildHybridAI — submission package (DRAFT)

Official rules read 25 Nov 2026 at https://firebasehybridaihackathon.devpost.com/rules. **Submission closes 30 Nov 2026, 2:00 PM PT (= 23:00 WAT).** Internal target 29 Nov.

## Compliance matrix
| Requirement (official) | Status | Evidence / action |
|---|---|---|
| Gen AI app using Firebase AI Logic | Implemented, **not yet run live** | `src/ai/firebase.ts` (`getAI`, `getGenerativeModel`, `generateContent`) |
| Web (Chrome) platform integrating Gemini Nano via Firebase AI Logic | Implemented, **untested on-device** | `InferenceMode.PREFER_ON_DEVICE`, `initializeDeviceModel` on user gesture; needs desktop Chrome + Firebase config |
| App Check required (debug tokens accepted) | Implemented (reCAPTCHA Enterprise or debug); **not configured** | `.env.example`; app refuses AI calls without it |
| Repo public on GitHub/GitLab with detectable OSS licence | LICENSE (Apache-2.0) committed; **repo not public** | owner approval + creation needed |
| Repo shows Firebase AI Logic called at runtime | Yes in code | `firebase.ts` |
| Text description: how Firebase AI Logic is used, features, value proposition | Draft below | |
| Demo video ≤ 3 min, public on YouTube, English | **Not made** | script below |
| Working project link for judging (hosted encouraged) | **Not deployed** | needs hosting approval |
| No production API keys/secrets/PII in repo or testing instructions | Verified: only `.env.example` committed | `git ls-files` checked |
| Pre-existing work disclosure; summary of what was built in period | Draft below | project began 25 Nov 2026 |
| Third-party tools licensed/credited | Draft below | |
| English | Yes | |
| Eligibility (18+/age of majority, not in excluded jurisdictions) | **[OWNER] confirm** | Nigeria is not on the excluded list in the rules text |

Judging criteria (equal weight, 1–5): Technological Implementation (effective use of hybrid inference), Design (complete coherent product), Potential Impact (credible, specific real problem/audience), Quality of the Idea (creative, non-obvious use; understanding of problem).

## Text description (draft)
**AccessBridge AI** helps blind and low-vision students act independently on university notices. Paste a notice and get an ordered checklist where every step is tied to the exact sentence in the notice.
**How we use Firebase AI Logic:** the browser calls `getGenerativeModel` in hybrid mode. If Chrome's built-in Gemini Nano is ready (user starts the one-time model download), analysis runs fully on the student's device, so the notice never leaves it; otherwise it falls back to Gemini in the cloud. Both paths use schema-constrained JSON output. The UI shows which path actually ran (from `response.inferenceSource`) and what that means for privacy. App Check protects the cloud path.
**What makes it different:** the model only *proposes*. Deterministic code verifies each quote exists in the notice, that dates/amounts/links match the quote, flags omitted fees/exemptions, contradictions and prompt-injection text, and turns a missing deadline into a follow-up question rather than a guess. It never claims more than a text check.
**Design:** keyboard-first, screen-reader-announced step-by-step mode, optional read-aloud, high-contrast and large text, Atkinson Hyperlegible font, no data stored.
**Impact:** a missed fee, document or exemption can cost a student a semester; independent task completion, not just reading aloud, is the goal. *Not yet evaluated with blind or low-vision users — planned via DSN co-design.*
**Built during the period:** everything in this repository (started 25 Nov 2026). Standard tools: Next.js, React, Zod, Vitest, Playwright, axe-core, Firebase JS SDK. AI coding assistant (Claude Code) used for development.

## Demo script (≤ 3:00, English; record real behaviour only)
0:00 Problem in one sentence + show notice. 0:20 Show device status panel and "Prepare on-device model" (real). 0:40 Analyse → result card showing the *actual* origin. 1:10 Keyboard-only: Tab to Next step, show announced evidence; read-aloud. 1:50 Negative case: flawed checklist → "may have been left out" warning for the fee/exemption. 2:15 Injection notice → refused step. 2:35 Cloud-only run, privacy note. 2:50 Close: limitations (no user study yet) and repo link.
Checklist: capture on supported Chrome desktop; if on-device cannot run, say so on camera and show the cloud path — do not simulate; captions in English; upload to YouTube as Public/Unlisted-visible, verify logged-out access; no third-party logos/music.

## Open items for the owner
Firebase project + config, App Check key/debug token, GitHub repo (public) approval, hosting approval, YouTube upload, Devpost registration/submission (I will not submit on your behalf without explicit instruction).
