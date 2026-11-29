# On-device eval: single-shot vs chunk mode vs sentence mode

**Run:** Sat 28 Nov 2026, 14:18–14:50 WAT (13:18–13:50 UTC).
- **Version measured:** commit `6019eba`. Sentence mode had **one action per sentence**. The multi-action change (up to 3 actions per sentence) came later and was **not** measured here.
- **Driver:** `npm run smoke:ondevice -- --grep "dev eval"`, driving `/dev/eval` on a local dev server (port 3300).
- **Browser:** installed Chrome 157, the dedicated test profile, Chrome's real built-in model (status `available`).
- No other CPU-heavy work ran at the same time.
- **Raw data:** `eval-2026-11-28.json`. It holds metadata only, no model text, and was saved after every row.

## Method
- **Notices:** synthetic and hand-labelled (`src/fixtures/eval.ts`):

  | Notice | Labels |
  |---|---|
  | Riverbend registration | 7 |
  | Riverbend hostel | 10 |
  | Lost wallet (F1 regression) | 1 |
  | Contradictory | 2 |

- **Configurations:** all in **Auto** (`prefer_on_device`), one run each:
  - `single`: the whole notice in one prompt.
  - `chunk600`: sentence-aligned parts of up to 600 characters, one prompt per part.
  - `sentence`: code picks candidate sentences, and each one goes to the model in its own single-turn prompt (`src/core/sentences.ts`).
- **Recall:** hand labels covered by the evidence span of an accepted (not unsupported) step.
- **Pass rate:** supported steps divided by all proposed steps.
- **Wall time:** measured in the page, from the start to the end of the analysis.
- **Cloud requests:** `generateContent` POSTs seen by Playwright on the page network. Also shown: runs whose `inferenceSource` was `in_cloud`.

## Results

| Notice | Config | Result | Recall | Pass rate | Steps (supported / needs review / unsupported) | Wall time | Prompts (failed) | Cloud requests | Sentences not turned into steps |
|---|---|---|---|---|---|---|---|---|---|
| registration | single | ok | 1/7 (0.14) | 0.00 | 0 / 1 / 0 | 66.4 s | 1 (0) | 0 | — |
| registration | chunk600 | ok | 6/7 (0.86) | 0.00 | 0 / 7 / 1 | 311.0 s | 2 (0) | 0 | — |
| registration | **sentence** | ok | **7/7 (1.00)** | 0.56 | 5 / 4 / 0 | 181.9 s | 9 (0) | 0 | 0 |
| hostel | single | **TIMEOUT** (180 s) | — | — | — | 180.0 s | 1 (1) | 0 | — |
| hostel | chunk600 | ok | 0/10 (0.00) | 0.00 | 0 / 1 / 0 | 496.4 s | 3 (2 timed out) | 0 | — |
| hostel | **sentence** | ok | **10/10 (1.00)** | 0.67 | 8 / 4 / 0 | 274.0 s | 13 (0) | 0 | 1 |
| lost wallet | single | ok | 1/1 (1.00) | 1.00 | 2 / 0 / 0 | 82.5 s | 1 (0) | 0 | — |
| lost wallet | chunk600 | ok | 0/1 (0.00) | 0.00 | 0 / 1 / 0 | 64.1 s | 1 (0) | 0 | — |
| lost wallet | **sentence** | ok | **1/1 (1.00)** | 0.67 | 2 / 1 / 0 | 58.8 s | 3 (0) | 0 | 0 |
| contradictory | single | ok | 2/2 (1.00) | 0.00 | 0 / 2 / 0 | 81.4 s | 1 (0) | 0 | — |
| contradictory | chunk600 | ok | 2/2 (1.00) | 0.00 | 0 / 2 / 0 | 83.9 s | 1 (0) | 0 | — |
| contradictory | **sentence** | ok | **2/2 (1.00)** | 0.50 | 1 / 1 / 0 | 41.4 s | 2 (0) | 0 | 0 |

### Totals

| Config | Recall | Supported / all steps | Wall time | Completed runs | Cloud requests |
|---|---|---|---|---|---|
| single | 4/20 | 2/5 | 410.7 s | 3 of 4 (1 timeout) | 0 |
| chunk600 | 8/20 | 0/11 | 955.4 s | 4 of 4 (2 parts timed out) | 0 |
| **sentence** | **20/20** | **16/26** | **556.0 s** | 4 of 4 | 0 |

## Decision
**Sentence mode is the on-device default** (`DEFAULT_DEVICE_METHOD = "sentence"` in `src/core/sentences.ts`). Chunk mode stays available as "In parts".
- **Recall:** sentence mode had the best recall on every notice, 20/20 labels in total against 8/20 for chunk mode and 4/20 for single-shot.
- **Pass rate:** sentence mode also had the best pass rate, 16 of 26 steps supported.
- **Failures:** it was the only configuration with no timeouts or failed prompts.
- **Speed:** sentence mode was 1.7× faster than chunk mode in total. It was slower than single-shot on registration (182 s vs 66 s), but single-shot found only 1 of the 7 steps there.
- **Cloud use:** every run made 0 cloud requests.

## Limits (read before quoting these numbers)
- **Runs:** one run per cell, so model nondeterminism is visible. The lost-wallet and contradictory notices each fit in one 600-character part, so `single` and `chunk600` sent the same prompt, yet lost-wallet scored 1/1 and 0/1.
- **Data:** 4 synthetic notices, labelled by the implementer. This is not a real-notice corpus and not a user study.
- **Recall ceiling:** recall counts span overlap with accepted steps. In sentence mode, the code-chosen quote is the whole sentence, so whenever the model says "step" its quote is in the notice. Recall therefore depends on the model's yes/no judgement and on the checks, not on quoting.
- **Hardware:** one PC, Chrome 157. Latency on other hardware will differ.

## Batching experiment, 3 sentences per prompt (Sun 29 Nov 2026): NOT measured, NOT adopted
- **Built** at `4b095ae`:
  - The `batch` method: numbered sentences in one prompt, a `{results:[{n, isStep, actions}]}` schema, and a missing answer counted as a failed sentence, never a silent drop.
  - Unit-tested in `tests/unit/sentences.test.ts`.
- **Planned:** 4 notices × {1, 3} sentences per prompt, each run in its own browser launch from an isolated git worktree, with nothing else running.
- **What happened** (04:04–11:20 WAT):
  - Run 1 (registration, 1 sentence per prompt) failed an assertion in the eval spec.
  - Run 2 (registration, batch of 3) could not launch the test-profile browser (180 s launch timeout).
  - Run 3 (hostel, 1 sentence per prompt) printed nothing for about 7 hours and was stopped at 11:23 WAT.
  - **No rows were recorded**, so there is **no measurement**.
- **Decision:** batching is **not adopted**. The default stays at one sentence per prompt, as measured on 28 Nov (above). The method stays in the code and in `/dev/eval` (`auto-batch3`) for a later clean run.
- These failures are part of the open on-device reliability issue in this automated profile (evidence register R22).
