# DSN — AI for the Visually Impaired Hackathon: application draft

**Status: DRAFT for owner review. Deadline 27 Nov 2026, 23:59 WAT (internal target 26 Nov).**
Source: https://datasciencenigeria.org/ai-for-visually-impaired-hackathon/ (read 25 Nov 2026). The actual form's fields were not visible to me; map this text onto the form. Items in **[OWNER]** can only come from you. Nothing below claims user testing, partnerships or adoption that has not happened.

## 0. Eligibility checklist (confirm before applying)
- [ ] Applicant(s) aged 18+ and **living in Nigeria** (official requirement).
- [ ] Applying as a team of 3–5, or as an individual (DSN places individuals into teams). **[OWNER: which? names/roles]**
- [ ] Selected-team dates: announced 4 Dec; **briefing 9 Dec is compulsory**; build 10 Dec–15 Jan; judging 18–29 Jan.
- [ ] Accessible form help available: NigerianAICollective@datasciencenigeria.ai

## 1. Track
**Inclusive Education and Learning** (AI solutions that make learning materials and educational content accessible). Secondary fit: Multilingual Voice Assistant (future).

## 2. Project name and one-liner
**AccessBridge AI — from information to independence.** An evidence-checked task assistant that turns a university notice into an ordered checklist a blind or low-vision student can navigate by keyboard or screen reader, with the exact source sentence behind every step.

## 3. The problem (specific)
Blind and low-vision students receive deadlines, fees, required documents and exemptions through notices that are often posted as images, long PDFs or WhatsApp text. Missing one mandatory step (a fee, a document, an exemption condition) can cost a semester's registration. Existing tools read text aloud or summarise it, but a fluent summary can silently drop or change a date or amount, and the student has no easy way to check. Reading aloud ≠ completing the task independently.
*[OWNER: add any first-hand or sourced evidence of this problem in Nigerian universities. Do not add statistics that are not sourced.]*

## 4. Our solution
Notice text → AI proposes tasks → **independent deterministic checks** → accessible, ordered checklist → user confirms each step.
- Every step is tied to a verbatim quote located in the notice.
- Dates, amounts, links and e-mails in a step must appear in the notice and in the cited quote; invented values are rejected.
- The checker flags: possibly-omitted fees/exemptions/deadlines, contradictions inside the notice (both values are shown, never silently resolved), missing deadlines (turned into a follow-up question instead of a guessed date), text in the notice that tries to instruct the AI.
- It separates three trust tiers: source located, machine-checked consistency of values, and the user's own confirmation. It never claims a step is verified, and says what was not checked (whether the AI read the notice well, or whether the notice itself is right).
- Step-by-step mode announces "Step X of N", the action and the evidence; optional read-aloud with stop/repeat; keyboard-first; high-contrast and text-size controls; Atkinson Hyperlegible font.

## 5. Technical feasibility — what actually exists today (verified 25 Nov 2026)
Working in the repository: strict-TypeScript Next.js app; typed task schema; deterministic verifier; safe handling of truncated/invalid AI output; automated unit and browser tests (verifier, parsing, workflow, adversarial and failure cases, keyboard flow, automated axe scans; exact counts and commit in `docs/engineering/EVIDENCE_REGISTER.md`); labelled sample mode.
Implemented but **not yet run against live AI** (needs Firebase project configuration): Firebase AI Logic hybrid inference (Chrome's built-in model with cloud fallback; reports which path ran). Separately, a direct browser test showed Chrome's built-in model runs on one development PC and returned structured JSON, while omitting one task from a two-task notice. See `docs/dsn/claims-register.md` for what we can and cannot claim.
Not done: manual screen-reader testing (NVDA/TalkBack), any testing with blind or low-vision participants, deployment.

## 6. Differentiation
- Task completion with **checkable evidence**, not narration of a document.
- Fail-closed verification outside the model; the model cannot mark itself verified.
- Honest inference reporting (device vs cloud) and privacy disclosure; notices are not stored.
- Built to grow to document ingestion, form preparation, Nigerian languages (only once validated), low-connectivity use.

## 7. Co-design and user-involvement plan (PROPOSED — none of this has happened yet)
DSN states solutions designed *with* blind and low-vision users score higher; we have **not** yet involved any. Plan, subject to your confirmation and participants' informed consent:
1. Before 9 Dec: **[OWNER]** identify at least one blind/low-vision collaborator or organisation to partner with (name, how recruited, consent).
2. Dec: task-based sessions (3–5 participants minimum) using their own screen reader/phone on four scenarios: a 7-step notice with an exemption; a missing deadline; screen-reader step navigation; detection of an omitted fee. Observer records completion without help, time, assistance requests, issues. No raw personal records collected.
3. Changes made after each round are logged; the final **accessibility note** (required by DSN) reports who was tested, what they said, what changed — real results only.
4. Accommodations/consent/pay for participants **[OWNER]**.

## 8. Proposed measurable outcomes (targets, not results)
| Metric | Target for the January prototype |
|---|---|
| Independent task completion (blind/low-vision participants, own AT) | measured and reported with sample size; target ≥ 80% on the 4 core tasks |
| Fabricated or altered date/amount shown as supported | 0 on the labelled fixture set |
| Mandatory fee/exemption omitted without a warning | 0 on the labelled fixture set |
| Median time to find all required steps vs. reading the notice unaided | measured; report both outcomes |
All targets are goals; we will report measured values and failures.

## 9. Development methodology
Evidence-first, test-driven vertical slices; deterministic regression tests for trust-critical logic; automated accessibility scans supplemented by manual screen-reader checks and user sessions; Git + CI; open-source (Apache-2.0); documentation following DSN's template for the January submission.

## 10. Plan to 15 Jan 2027 (if selected)
10–20 Dec: sessions round 1, live AI + deployment, fixes · 21 Dec–5 Jan: document/PDF text input with source-offset preservation, round 2 · 6–12 Jan: multilingual/low-bandwidth feasibility (only validated claims), docs, video (≤5 min) · 15 Jan: submit.

## 11. Team and experience **[OWNER — I cannot supply this]**
Names, roles, GitHub/Kaggle/Zindi links (DSN checks for "real, checkable skill"), lived-experience member or plan, state/zone of residence (DSN selects across six geopolitical zones). Repository link only after you approve making it public.

## 12. Nigerian realities (DSN objective)
Works on a modest laptop browser with no install; runs on-device where Chrome supports it (no data cost); degrades to cloud; text-only, low data. Local languages: **not claimed** — roadmap item pending consented evaluation.
