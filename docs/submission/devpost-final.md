# AccessBridge Edge

**Tagline:** Turns notices that screen readers can't read into spoken steps you can check, on your own device.

## Inspiration
Most important notices don't arrive as tidy text. They arrive as a photo of a notice board, a flyer forwarded to a group chat, a scanned PDF. A sighted person glances at one and knows what to do by Friday. A screen reader meets the same image and says one word: "image."

AI looks like the obvious fix, until you think about who is reading the answer. If a summary drops a late fee or invents a deadline, a sighted reader catches it by glancing back at the original. A blind reader can't. So trust has to be built into the tool, not left to the user.

## What it does
AccessBridge Edge takes a notice in whatever form it arrives (pasted text, a photo or screenshot, a PDF, or a voice note) and turns it into an ordered checklist you can listen to.

Every step comes with the sentence it was taken from. Choose "Show where it says this" and the exact words are highlighted in the original. Deadlines and fees appear on each step, and anything the notice doesn't say is listed as unknown, never filled in.

It is built for screen readers and keyboards first. Steps are announced as they arrive, "Read all aloud" walks through them with pause, repeat and speed controls, and you can ask a question about the notice. An answer only appears with the sentence that supports it. Otherwise you hear "The notice doesn't say."

It also keeps working when the connection doesn't. With no internet, it still reads a photographed flyer (after a one-time 8.2 MB download) on the device and lists every date, amount and link in it.

## How we built it
The rule we built around: the AI suggests, and code decides.

- **Hybrid inference with Firebase AI Logic.** Chrome's built-in Gemini Nano runs on the user's own device first. Gemini in the cloud, protected by App Check with reCAPTCHA Enterprise, is used only when the user chooses it. Every step is labelled with where it was actually produced, taken from the SDK's own report rather than from a setting.
- **Small questions for a small model.** On-device models struggle with "find every task in this document," so we stopped asking that. Code picks out the sentences that could hold an instruction, and Gemini Nano judges them one at a time. Steps appear as they are found, so the first one is ready in seconds instead of at the end.
- **A checker that refuses to guess.** Every step is tested against the notice: its quote must exist and support the step, and every date, amount and link must appear in it. It catches what a summary would hide: a date like 03/12/2026 that could mean 3 December or 12 March, "this Sunday" on a notice dated on a Sunday, or "exempt from paying" read as "pay."
- **On-device reading.** Photos and PDFs are read on the device with Tesseract.js and pdf.js, saved for offline use as an optional 8.2 MB download.

Built with Next.js and React on Vercel, Firebase AI Logic, App Check, reCAPTCHA Enterprise, Tesseract.js and pdf.js, and tested with Vitest, Playwright and axe-core.

## Challenges we ran into
Our first on-device version found 4 of the 20 steps in our test notices. Instead of reaching for a bigger model, we changed the question we asked. Sentence by sentence, the same model found all 20.

Chrome's built-in model can also stall. A watchdog now notices within 60 seconds and offers to finish in the cloud (with permission) or with basic reading, instead of leaving someone waiting in silence.

We also found two cases in the SDK version we used where a request meant for the device could reach the cloud. Both are now blocked in our own code before anything is sent.

## Accomplishments that we're proud of
- 20 of 20 hand-labelled steps found on the device, up from 4, with zero requests to the cloud.
- On a live nine-step notice, the first step was ready after about 16 seconds.
- A photographed flyer turned into a list of the dates and fees it could read offline in about 2 seconds on a desktop processor slowed four times to mimic a budget phone.
- 262 unit tests and 83 end-to-end tests, automated accessibility checks in normal and high-contrast modes, and a Lighthouse accessibility score of 100.

## What we learned
- Small models do their best work on small, precise questions.
- Privacy promises have to be enforced in code, not assumed from a setting's name.
- Accessibility isn't a coat of paint. Every loading, error and offline state has to make sense when it is heard rather than seen.

## What's next for AccessBridge Edge
- Testing with blind and low-vision users, starting in Nigeria, with results published as measured.
- Native Android and iPhone apps using on-device Gemini Nano and Apple's on-device models.
- A WhatsApp number you can forward a notice to.
- Voice commands and more languages.
- Reminders before each deadline.

## Built during the contest
Everything in this repository was built during the contest period, starting 25 November 2026. Claude Code, an AI coding assistant, was used during development. Open-source libraries are credited in the repository.

---

## Owner check
Checked Mon 30 Nov 2026, about 00:20 WAT, against `docs/06-testing-and-evidence.md` and `docs/submission/evidence/`. The text above is word for word what the owner supplied. Nothing in it was changed. Each item says whether it matches and, if not, what to paste instead.

**Mismatches and wording to fix before pasting**
1. **Changed on the owner's instruction (30 Nov, 13:10 WAT):** "in about 3 seconds on a throttled low-end phone profile" now reads "in about 2 seconds on a desktop processor slowed four times to mimic a budget phone". The text above is word for word as supplied, except for this line and the owner-approved changes listed under item 6.
   - Source: three runs on their own, with nothing else running, on 29 Nov at 23:54 WAT: 1,979, 1,904 and 1,916 ms (`lowend-offline-basic-standalone-2026-11-29.json`). Setting: a 360×640 window, the CPU slowed 4× by Chrome DevTools, offline.
   - The first recorded run (28 Nov) took 2,963 ms. Inside the full parallel test gate, which shares the CPU, the same test takes 4.4–10.1 s (`lowend-offline-basic.json` is rewritten by every gate run).
   - **Still to check: "a list of dates and fees".** The timing test only checks that Basic reading appears, not which items were found. On 30 Nov, an unthrottled offline run on the same sample flyer found both dates, the ₦5,000 late fee and the email, but **missed the ₦30,000 fee**: text recognition misread it. Safer wording: "...turned into a list of the dates and fees it could read...". Your call.
2. **"With no internet, it still reads a photographed flyer on the device"** (What it does). This is true only after "Offline reading" (8.2 MB) has been downloaded while online. Basic reading of pasted text needs no download.
   - Suggested: "With no internet, it still reads a photographed flyer on the device (after a one-time 8.2 MB download) and lists every date, amount and link in it."
3. **"the first step was ready after 16 seconds"** (Accomplishments). Measured: 16,460 ms (Automatic) and 16,390 ms (This device only). Each was a single run on 29 Nov on deployment `dpl_BjzcF9…`, the build before the freeze. It has not been re-run on the submitted build `dpl_GFwT…` (`ondevice-2026-11-29.md`).
   - "16 seconds" rounds 16.5 down. Suggested: "after about 16 seconds".
4. **"a voice note"** (What it does). Voice notes are turned into text in the cloud, after the user agrees. They are never handled on the device (`src/ai/firebase.ts`, app copy "Voice notes are turned into text in the cloud. We'll ask first."). The sentence doesn't claim otherwise, but a judge could read it as on-device.
   - Optional: "(voice notes are transcribed in the cloud, only after you agree)".

5. **Read all aloud has not been heard speaking on this PC.** On 30 Nov, the owner's normal Chrome showed "No speech voice is available on this device." Automated Chrome and Edge also listed no voices. The text says "Read all aloud walks through them with pause, repeat and speed controls". The controls exist and are tested, but audible speech is unverified on this PC. Please test it on your phone or another computer before submitting. If it doesn't speak there either, change the line to "Read all aloud uses your device's own voices, with pause, repeat and speed controls".

6. **Owner-approved wording applied (30 Nov, 14:10 WAT):** "the dates and fees it could read" (Accomplishments), "(after a one-time 8.2 MB download)" (What it does), and "after about 16 seconds" (Accomplishments). Items 1–3 above are resolved by these. One note: "lists every date, amount and link in it" in What it does is true of the large-print S8 flyer, but offline reading missed "₦" amounts on the smaller sample flyers. "Lists the dates, amounts and links it finds" would be safer.

7. **Checker gap seen on film: FIXED (30 Nov, 15:56 WAT, owner-approved exception to the freeze).** In take A1 the model turned "Students admitted on the State Merit Scholarship are exempt from the acceptance fee." into "Do not pay the acceptance fee." with no condition, and the checker marked it "Found in your notice".
   - **Fix (`ecd89ec`):** if a step's quote limits who or when it applies (a restrictive subject like "Students admitted on…" or "Learners over 60", or an "if/unless/except" clause), and the step doesn't keep it, the step becomes **Check this step**: "This applies only to some people: '…'. Check whether it applies to you." The restriction is shown verbatim as the condition chip ("Only if: Students admitted on the State Merit Scholarship"). An exemption turned into a blanket "do not…" is never plain "Found".
   - **Tests:** three new conformance fixtures: the take A1 case, the "Learners over 60" case, and a positive control that stays supported. The existing negation fixtures pass unchanged.
   - **Gate:** `verify-ecd89ec.txt`, exit 0, 271 unit, 83 e2e. Deployed `dpl_EaqBU2rHwaMzVX1qLMZguX7SraGD`, rollback `dpl_2LhF…`, smoke:prod 4/4.
   - **On-device re-run** (`evidence/recheck-a1-dpl_EaqBU….json`): the model did **not** produce the "Do not pay" step this time. It made "Check your admission status." with the chip "If you received a State Merit Scholarship." (shown as "Check this step"); before the fix, that condition was discarded. The exact take-A1 case is proven by the fixture, not by this run.
   - The video still keeps the old step 3 off screen. That footage is from before the fix.

**Checked and matching**
- **"installs from the browser on phones and computers"**: this phrase does not appear in the supplied text, so nothing needed changing. If you add it, write "installs from the browser". Install has been tested in emulation only, never on a real phone (README, Honest limits).
- **20 of 20 and 4 of 20, zero cloud requests**: these match `05-on-device-eval.md` and `eval-2026-11-28.json`.
  - The eval used 4 synthetic notices with one run per setting, on Chrome 157 on one PC, on 28 Nov, at commit `6019eba`. That was before multi-action sentences were added.
  - The single-prompt hostel run timed out at 180 s and counts as 0 found.
  - "Our first on-device version" is fair: the single prompt was the original method.
- **Nine-step notice**: matches. 9 steps, all made on the device, with 0 `generateContent` requests.
- **8.2 MB**: matches. 8,241,862 bytes, measured in the browser (`offline-reading-download.json`).
- **262 unit and 83 end-to-end tests**: matches `verify-fa28244.txt` (freeze) and `verify-02ee735.txt` (release). The 83 e2e count covers both the desktop and the Pixel 7 emulation projects.
- **Accessibility checks in normal and high contrast**: matches. `tests/e2e/journey.spec.ts` runs axe on the results in both modes.
- **Lighthouse accessibility 100**: matches for `/` and `/app` on the submitted deployment `dpl_GFwT` (`lighthouse/alias-dpl_GFwT-*.report.json`), with one run each. Performance was 78 and 73, which the text doesn't mention.
- **60-second watchdog**: matches the handoff and `ondevice-2026-11-29.md`. On 29 Nov it fired on 2 of the 4 automated runs: hostel after 6 steps, and lost wallet with no steps.
- **"two cases in the SDK version we used where a request meant for the device could reach the cloud"**: matches `docs/03-security-and-privacy.md` §0 (`firebase` 13.4.0).
  - Case 1: `PREFER_ON_DEVICE` falls back to the cloud silently.
  - Case 2: when there is no `LanguageModel`, even `ONLY_ON_DEVICE` calls the cloud.
  - Both controls are unit-tested and e2e-tested.
- **Cloud "used only when the user chooses it"**: matches the routing in `docs/03` §0.
  - The last human cloud check was on 28 Nov, on an earlier build (R18, "6,329 ms").
  - Automation can't prove the cloud path, because App Check refuses automated browsers.
  - **New, 30 Nov:** the owner's Edge run (the S9 clip) is a human check on the submitted build. The consent dialog appeared, and all 3 steps said "Made in the cloud" (`evidence/cloud-human-check-2026-11-30.md`).
- **03/12/2026, "this Sunday" on a Sunday, "exempt from paying"**: matches the unit tests (`tests/unit/relative.test.ts`, `tests/unit/verify.test.ts`) and the fixtures in `src/fixtures/notices.ts`.
- **Built from 25 November 2026**: the first commit is 25 Nov 2026, 15:38 WAT (`771e94e`). Owner: confirm this against the contest's official start date.
- **Open-source credits**: `NOTICE` lists Tesseract.js, pdf.js, Next.js, React, Zod, the Firebase JS SDK and the Atkinson Hyperlegible font.
- **"Reminders before each deadline"** (What's next): a calendar (.ics) export of the dated steps already exists (`117eca0`). Reminders as such are not built, so the line is accurate. You could mention the export if you like.
