# ADR 0001 — Architecture and contest-source reconciliation

Date: 2026-11-25. Status: accepted.

## Context
- Product: AccessBridge AI turns an academic notice into an evidence-checked, ordered task checklist for blind/low-vision students.
- Google #BuildHybridAI (official rules read 2026-11-25): Firebase AI Logic is mandatory, Web (Chrome) must integrate Gemini Nano via Firebase AI Logic, App Check is required (debug tokens accepted), public GitHub/GitLab repo with a detectable OSS licence, demo video <= 3 min on YouTube in English, project must call Firebase AI Logic at runtime. Deadline 30 Nov 2026 14:00 PT (= 23:00 WAT). Judging: Technological Implementation (hybrid inference), Design, Potential Impact, Quality of the Idea.
- DSN (official page read 2026-11-25): applicants must live in Nigeria, 18+, teams of 3-5 or individual placement; applications close 27 Nov 23:59 WAT; selected teams 4 Dec; compulsory briefing 9 Dec; build 10 Dec - 15 Jan; judged on accessibility testing with blind/low-vision users, etc.
- Firebase AI Logic is a **client** SDK (on-device Gemini Nano only exists in the browser; cloud calls go through Firebase's proxy guarded by App Check).

## Decisions
1. **Next.js 16 App Router modular monolith, strict TypeScript.** Inference runs in the browser via `firebase/ai` (hybrid). There is no server AI route: a server relay would defeat on-device inference and add a second secret surface.
2. **The model is untrusted.** The AI returns a *proposal* (Zod-validated). `src/domain/verify.ts` is the only code that assigns evidence status. The proposal schema contains no "verified" field the model could set.
3. **Evidence = verbatim quote located in the notice** (normalised matching with offset mapping), plus deterministic checks of dates, amounts, URLs/e-mails, mandatory wording, omissions (uncovered fee/exemption/mandatory sentences) and conflicting values.
4. **Honest statuses.** "Quote found + structured claims match quote" (machine-checked) is never presented as "true"; every plan keeps a human-confirmation step.
5. **Inference origin is reported from `response.inferenceSource`**, never from the user's chosen mode. Sample mode is a labelled fixture replay, never presented as AI.
6. **Ephemeral by default.** Notice text and progress live in memory only; nothing is persisted or sent to our servers; telemetry stores no notice content.
7. **Reconciliation:** compendium says "genuine local inference"; the official rules require integrating Gemini Nano via Firebase AI Logic on Web and judge hybrid use but do not state a hard local-only gate. We implement `PREFER_ON_DEVICE` with explicit device-model initialisation on user gesture and honest cloud fallback.

## Alternatives rejected
- Server-side AI route (loses on-device path, adds secret surface).
- Heavy agent frameworks / plugin packs (UEOS D-002).
- Static demo outputs (violates "no faked subsystem").

## Trade-offs
- Client-side inference means App Check + Firebase quotas are the abuse boundary; we rely on Firebase enforcement, not our own rate limiter.
- Verification is lexical, not semantic: it cannot prove a paraphrased instruction is *meaningful*, only that the cited source text and the dates/amounts it states are present and consistent.
