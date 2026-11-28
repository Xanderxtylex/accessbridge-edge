# Google #BuildHybridAI — submission package (DRAFT, not submitted)

Exact rule sentences, URL and access time: `rules-excerpt.md`. **Submission closes 30 Nov 2026, 2:00 PM PT (= 23:00 WAT).** Internal target 29 Nov. Status here follows the evidence register; nothing below is submitted.

## Current status of the "hybrid" claim: **works on localhost; NOT yet demonstrated on the deployed origin**
Both Firebase AI Logic paths ran live on 2026-11-26 in desktop Chrome 157 (`evidence/03-live-hybrid-results.md`): `on_device` and `in_cloud` were each reported by the SDK, and the UI badge follows the SDK. Honest caveats for the video and text: the on-device model returned only 1 of 7 steps (the checker flags the rest as possibly left out); cloud output varies between runs; the deployed origin, the production App Check provider and the "Gemini Nano 4" wording remain unverified. Cloud-only must never be presented as hybrid.

## Compliance matrix
| Requirement (official) | Status | Evidence / action |
|---|---|---|
| Gen AI app using Firebase AI Logic | Run live on localhost (cloud and on-device); **deployed origin untested** | `src/ai/firebase.ts`; adapter tested with a mocked SDK only (`tests/unit/firebase-adapter.test.ts`) |
| Web (Chrome) entry integrating Gemini Nano via Firebase AI Logic | On-device path ran through Firebase on localhost (`inferenceSource` = on_device); **not yet on the deployed origin** | Chrome's on-device model is `available` on this PC and runs via the Prompt API directly; Firebase path pending config. Rules say "Gemini Nano 4"; Chrome's manifest says `v3Nano` — **ask organisers** (see rules-excerpt.md) |
| App Check required (debug tokens accepted) | Implemented (reCAPTCHA Enterprise for deployed builds; debug provider local-only, impossible in production builds); **not configured** | `src/ai/config.ts`, `docs/03-security-and-privacy.md`; app makes no AI call without it |
| Public repo on GitHub/GitLab with detectable OSS licence | `LICENSE` (Apache-2.0) committed; **repo not public** (needs owner approval) | |
| Repo shows Firebase AI Logic called at runtime | Yes in code | `src/ai/firebase.ts` |
| Text description | Draft below | |
| Demo video ≤ 3 min, public on YouTube, English | **Not made** (not to be recorded by the agent) | script + checklist below |
| Working project link | A **sample-only** public page exists (live AI not configured there) | see EVIDENCE_REGISTER; production-status decision pending owner |
| No production keys/secrets/PII in repo or instructions | Scan: no findings in working build output and full git history (self-tested scanner) | `npm run scan:secrets` |
| Pre-existing work disclosure + summary of what was built in the period | Draft below | project started 2026-11-25 |
| English | Yes | |
| Eligibility | **[OWNER] confirm** | Nigeria is not in the excluded list in the rules text |

Judging (equal weight, 1–5): Technological Implementation (effective use of hybrid inference), Design, Potential Impact, Quality of the Idea. Stage One is pass/fail on "includes all Submission requirements".

## Text description (draft; edit after live evidence exists)
**AccessBridge AI** helps blind and low-vision students act on university notices. Paste a notice and get an ordered checklist where every step cites the exact sentence of the notice.
**How we use Firebase AI Logic:** the browser calls the hybrid SDK (`getGenerativeModel`, `PREFER_ON_DEVICE`). If Chrome's built-in model is ready (the user starts the one-time download from a button), analysis runs on the student's device; otherwise it falls back to Gemini in the cloud. Both paths request schema-constrained JSON. The result card shows which path ran, taken from `response.inferenceSource`, with the privacy consequence. App Check protects the cloud path. *[Keep this paragraph only if both paths are demonstrated.]*
**What makes it different:** the model only proposes. Deterministic code checks that each quote exists in the notice and that dates, amounts and links in a step are consistent with that quote, flags possibly omitted fees/exemptions, contradictions and text aimed at the AI, and turns a missing deadline into a follow-up question. It reports three separate tiers (source located; consistent values; the user's own confirmation) and never claims a step is verified.
**Design:** keyboard-first step-by-step mode, optional read-aloud, large text and high contrast, Atkinson Hyperlegible font, nothing stored.
**Impact:** a missed fee, document or exemption can cost a student a semester. *Not yet evaluated with blind or low-vision users; planned through DSN co-design.*
**Limitations to state:** text paste only; English only; the local model can omit tasks (observed; the checker flags omissions); no manual screen-reader testing yet.
**Built during the period:** everything in this repository (started 2026-11-25). Standard tools: Next.js, React, Zod, Vitest, Playwright, axe-core, Firebase JS SDK. Claude Code (AI coding assistant) was used for development.

## Demo script (≤ 3:00, English). Only beats marked ✔ are implemented AND tested today
| Time | Beat | Status |
|---|---|---|
| 0:00 | One-sentence problem; show Sample 1 notice | ✔ |
| 0:20 | Device panel: real `availability()` result; click "Prepare on-device model" if `downloadable` | ✔ UI; **needs Chrome desktop** |
| 0:40 | Analyse with Live AI → result card shows the **actual** origin badge (on-device run shows the omission warnings) | ✔ localhost; deployed origin untested |
| 1:10 | Keyboard-only: Tab to "Next step"; announced step, evidence, three tiers; read-aloud | ✔ |
| 1:50 | Sample 2: flawed checklist → "may have been left out" warnings (fee, exemption) | ✔ |
| 2:15 | Sample 3: notice aimed at the AI → refused step, warning banner | ✔ |
| 2:30 | Cloud-only run + privacy note; state the fallback honestly (warm up first: first cloud call took 30 s) | ✔ localhost; deployed origin untested |
| 2:50 | Close: limitations (no user study yet, no manual screen-reader test) and repo link | ✔ |
If live evidence is missing on recording day, do **not** show or imply it; either cut those beats or report NO-GO for the hybrid claim.

## Recording checklist (owner records; agent does not)
- [ ] Desktop Chrome 139+; show the version (`chrome://version`) briefly; note installed model state (`chrome://on-device-internals`).
- [ ] No Chrome flags beyond what `evidence/` records; model already downloaded **before** recording (download takes minutes).
- [ ] Both paths shown with the badge visible on screen: one run `On this device`, one `In the cloud`.
- [ ] If on-device cannot run on camera, say so and show only what ran. Never simulate.
- [ ] English narration or English subtitles; ≤ 3:00 (only the first 3 minutes are judged).
- [ ] Browser console/DevTools hidden; no API keys, tokens, `.env.local` or private URLs on screen.
- [ ] No third-party logos or music. Upload to YouTube as publicly visible; verify logged-out playback.
- [ ] Link the **deployed** URL used in the video; keep it free and unrestricted until judging ends.

## Open items for the owner
Firebase project + config + App Check key; Google Cloud API-key referrer restriction; GitHub repo (public) approval; decision on the existing public sample page; YouTube upload; Devpost submission (agent will not submit).
