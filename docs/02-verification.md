# 02 How we check (the AI proposes, code decides)

| Stage | Who decides | Where |
|---|---|---|
| Which sentences might hold a step | Code: requirement words, dates, amounts, links; headings, greetings, sign-offs and name lines skipped | `src/core/sentences.ts` |
| Is this sentence a step, and what is the action | The model: one sentence per prompt, JSON `{isStep, actions[]}` | `src/ai/firebase.ts` |
| The step's quote, dates, amounts, mandatory flag | Code, from the sentence itself | `tasksFromSentence` |
| Evidence status: Found / Check this step / Not in your notice | **Code only** | `src/core/verify.ts` |
| Where each step was made | The SDK's `response.inferenceSource`, never a setting | `src/ai/firebase.ts` |

## What the verifier checks
- **Quote:** the cited quote must be found in the notice (it tolerates whitespace and quote-mark differences). If it isn't, the step is not shown as a step; it is listed under "Not added".
- **Values:** every date, amount, link and e-mail in the step must appear in its quote, and in the notice.
- **Ambiguous numeric dates** (03/12/2026) are flagged unless the notice settles the format, and the reason is stated.
- **Relative dates** ("this Sunday", "next week") get their readings computed from the notice's own date. All plausible readings are stated, never one silently picked. A deadline tied to an event ("within 48 hours of allocation") is shown as a condition.
- **Negation and mandatory wording, conditions and exemptions** must match the quote.
- **Contradictions:** different dates or amounts for the same thing are reported.
- **Possibly missing:** sentences with a fee, deadline, exemption or requirement that no step covers are listed under "Also in your notice".
- **Text that instructs an AI** is ignored, and the user is told.
- **Conformance fixtures** (`fixtures/conformance/*.json`) are the contract any other platform's verifier must meet.

## Ask about this notice (`src/core/ask.ts`)
- An answer is shown only with a sentence that is really in the notice.
- If the answer states a date or amount that isn't in that sentence, it is marked "Check this answer".
- Otherwise the reply is "The notice doesn't say."

## What we cannot check
- Whether the AI understood the notice well, or whether the notice itself is right.
- The trust line under every checklist says so: "Please confirm what each step means."
