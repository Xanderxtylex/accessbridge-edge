# Devpost draft: AccessBridge Edge (DRAFT, the owner submits)

> Measured numbers only. Each number traces to `docs/06-testing-and-evidence.md`. Review the wording and the bracketed owner items, then paste. Nothing here has been submitted.

## Tagline
Notices you can hear, and trust: on-device AI that turns flyers and messages into spoken, source-checked steps.

## Inspiration
A sighted person glances at a flyer and knows what to do. A screen reader meets an image and says nothing. And an AI summary can quietly drop a fee or invent a deadline. For blind and low-vision people, a missed fee or deadline in a school, council or community notice can have real consequences.

## What it does
- **Input:** paste text, add a photo or screenshot (read on your device by local text recognition), open a PDF, or add a voice note (turned into text in the cloud, only after you agree).
- **"Make my checklist":** you get ordered steps with deadlines and fees. Each step is marked "Found in your notice", "Check this step" or "Not in your notice", and "Show where it says this" highlights the exact sentence.
- **Read all aloud**, with Previous / Pause / Next, Repeat and speed, plus keyboard shortcuts.
- **Ask about this notice:** an answer is shown only with the sentence it comes from; otherwise "The notice doesn't say."
- **Basic reading:** with no AI and no connection, it still finds every date, amount and link.

## How we built it: hybrid AI with Firebase AI Logic
- **Firebase AI Logic** (`getGenerativeModel`) runs **Chrome's built-in Gemini Nano on the device first** (`PREFER_ON_DEVICE` / `ONLY_ON_DEVICE`) and **Gemini in the cloud only after the user agrees** (`ONLY_IN_CLOUD`). App Check (reCAPTCHA Enterprise) protects the cloud path.
- **"Made on this device" / "Made in the cloud"** on each step comes from the SDK's `inferenceSource`, never from a setting.
- **Sentence mode:**
  - Code picks the sentences that may hold a step, and the on-device model judges one at a time with a small JSON schema.
  - Steps appear as they are found.
  - A 60-second watchdog recovers from a stalled on-device model, offering the cloud (with consent) or Basic reading instead of hanging.
- **The AI proposes, code decides.** A deterministic verifier checks that every step's quote is in the notice and that its dates, amounts and links appear in that quote. It also flags:
  - ambiguous dates ("03/12" could be 3 December or 12 March);
  - relative dates ("this Sunday": both possible dates are stated);
  - contradictions;
  - text that tries to instruct the AI.

  Sentences that might matter but became no step are listed, so nothing is dropped silently.
- **Stack:** Next.js, a PWA with offline Basic reading, Tesseract.js and pdf.js self-hosted for on-device reading, Vitest, Playwright and axe.

## Results (measured)
- **On-device eval** (Chrome 157, one PC, 4 synthetic notices, 28 Nov): sentence mode found **20 of 20** hand-labelled steps; the whole notice in one prompt found **4 of 20**. **0 cloud requests** in every on-device run.
- **Live site, registration notice** (29 Nov): **9 steps made on the device**. The first appeared after **16 s**, all were done in **145 s**, with 0 cloud requests. Before sentence mode, the same notice gave 2 steps.
- **Cloud, a human check** on the earlier build (28 Nov): "In the cloud … 6.3 s".
- **Offline Basic reading** of a flyer photo: **about 2 s** on a desktop processor slowed four times to mimic a budget phone (superseded by `devpost-final.md`).
- **Offline reading download:** **8.2 MB**, stated before you download.
- **Quality gate:** 262 unit and 83 end-to-end tests, axe in normal and high contrast, and automated design guards (no developer jargon, 48 px targets, no sideways scroll at 320 px, motion off when reduced).

## Challenges
- **Chrome's built-in model sometimes stalls.** Two of five automated notices on 29 Nov hit the watchdog; the app recovered instead of hanging. A single-prompt approach missed most steps, which led to sentence mode.
- **Automated cloud testing:** App Check correctly refuses automated browsers, so cloud checks need a human.

## What's next
- Testing with blind and low-vision users.
- Native Android (Firebase AI Logic hybrid with Gemini Nano) and iPhone apps.
- A WhatsApp channel.
- Voice commands.
- One Rust verifier core shared across platforms.

## Built with
Firebase AI Logic, Gemini, Gemini Nano (Chrome built-in AI), App Check, reCAPTCHA Enterprise, Next.js, React, TypeScript, Tesseract.js, pdf.js, Playwright, Vitest, axe-core, Vercel.

## Links and owner items
- **Live:** https://accessbridge-ai-rho.vercel.app
- **Repository:** [OWNER: the public GitHub URL after running the commands in `docs/submission/gh-commands.md`]
- **Video:** [OWNER: YouTube URL, 3 minutes or less, English]
- **Built during the contest period:** everything in this repository (started 25 Nov 2026). Claude Code (an AI coding assistant) was used for development. [OWNER: confirm eligibility]
