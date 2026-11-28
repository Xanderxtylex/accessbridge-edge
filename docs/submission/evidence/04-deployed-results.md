# Deployed-origin smoke results (production alias)

The owner ran these checks by hand in their normal desktop Chrome profile (Chrome 157, Windows 11) on Sat 28 Nov 2026, about 03:40–03:58 WAT.
- **Origin:** `https://accessbridge-ai-rho.vercel.app`
- **Deployment:** `dpl_59zWMHaEzF53XX9mEBU27BhFwxCL`, a CLI deploy created on 26 Nov at 14:20 WAT, after HEAD `95de753` (05:49 WAT). Vercel does not record a commit for CLI deploys. `95de753` is docs-only, so the app code equals `de3c3d0`.
- **Rollback target:** `dpl_CrV9XcMhRFsFawemGxLdehzYGvc8` (the old sample-only page).
- **Recorded by:** the implementer, from the owner's report. The implementer did not observe these runs, and no screenshots were captured.
- **Notice used:** the St. Xavier's lost-wallet notice, a public sample text of 467 characters. It is not stored in this repository (see F1).

Only metadata is recorded here. No tokens, environment values or request bodies were captured.

## Results

| Check | Mode | What the page showed (verbatim from owner) | Network / console | Result |
|---|---|---|---|---|
| (a) | Prefer on this device | Badge: "On this device (Chrome's built-in model) · 43,107 ms" and "Your notice was processed on this device and was not sent to Google's servers for this analysis." Status line: "On-device model: The on-device model is ready on this computer. (Chrome 157 (desktop))" | `generateContent` filter: 0 requests during the run. Console: "This page uses Chrome's Built-In AI features (LanguageModel)" | Pass. 1 step produced; see F1 |
| (b) | Cloud only | Badge: "In the cloud (Google Gemini through Firebase AI Logic) · 2,587 ms" and "Your notice text was sent to Google's cloud AI service to produce this analysis." | `gemini-3.5-flash-lite:generateContent` → 200 (preflight 200) | Pass |
| (c) | App Check (production provider) | n/a | reCAPTCHA Enterprise loaded (`enterprise.js`, `reload`, `clr`, all 200). App Check `exchangeToken` → 200 (preflight 200). No debug-token message in the console | Pass. The reCAPTCHA Enterprise provider was exercised from the deployed origin |
| (d) | Cloud only, DevTools throttling = Offline | Heading "The notice could not be turned into a checklist", then "You appear to be offline. Cloud analysis needs a connection; nothing was sent." and "No checklist is shown. You can edit the notice and try again, or switch to the stored sample." | `generateContent` (failed) `net::ERR_INTERNET_DISCONNECTED` | Pass: it failed closed and no checklist was rendered. See F2 |

DevTools showed **1 issue**. The owner did not open it, so it is recorded as **unexamined**.

Decision: all four checks passed, and no debug token was involved. **No rollback.**

## Adverse findings (P0, scheduled for Phase 1)

### F1. The verifier checks that a quote exists, not that it supports the step
On-device output had 1 step: "Hand back the found wallet to the Office." Both its evidence quote and its "Applies if" condition were the reward sentence: "The student who returns the wallet will be rewarded by the school authorities and a one day free meal from the canteen would be provided". The supporting sentence was not used. The verifier marked the step "Source located" because that quote does exist in the notice.

Cloud output for the same notice cited the correct sentence: "If any of the students finds the wallet, they are requested to hand it back to the Office". It also raised an irrelevant follow-up question: "What specific time on 11/03/2022 was the wallet lost?"

This was a real failure of the trust signal. A quote that exists but doesn't support its step was shown at the same tier as a correct one.

Planned fix:
- A deterministic per-step support check: the step's key action terms and entities must overlap its quote, with a measured threshold. If they don't, the step shows "Quote may not support this step" and is marked Needs review.
- "Applies if" gets the same check, and it must come from conditional language in the source. Otherwise it is dropped.
- Follow-up questions are filtered so only ones relevant to completing a task remain.
- A synthetic analogue of this notice becomes a regression fixture.

### F2. Offline is a dead end even when the device could do the work
Failing closed under Cloud only is correct. But when the browser is offline (or the cloud call fails with a network error) and the on-device model is ready, the page should offer to run on this device. That must be an explicit action: keyboard-operable and announced in a live region. In Prefer on this device mode, being offline should route to the device automatically and be labelled truthfully.

## What this establishes
- Both Firebase AI Logic paths ran from the **deployed production origin**, with the **reCAPTCHA Enterprise** App Check provider. The badge matched the network evidence: no cloud request in on-device mode, and a 200 `generateContent` in cloud mode.
- On-device latency on the deployed origin was 43.1 s for a 467-character notice. That is slower than the 25–34 s measured on localhost; it is a single run, and the notices differed.

## What this does not establish
- These were manual runs, done once each. The implementer did not observe them, and no screenshots were captured.
- The DevTools issue is unexamined.
- Step quality is not established: see F1.
- Screen-reader and user testing were not performed.
