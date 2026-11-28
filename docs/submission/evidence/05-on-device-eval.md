# On-device eval: single-shot vs chunked

**Status: NOT YET RUN.** No numbers have been measured, so this file contains none. They will be added only from the owner's run of `/dev/eval`.

## Method
- **Route:** `/dev/eval`, which exists only under `npm run dev`. Production builds have no such route (`page.dev.tsx`), and the build scan checks for its marker.
- **Notices:** synthetic and hand-labelled (`src/fixtures/eval.ts`):
  - Riverbend registration: 7 labels
  - Riverbend hostel: 10 labels
  - Lost wallet (the F1 regression): 1 label
  - Contradictory: 2 labels
- **Configurations:**
  - `only_on_device` single-shot
  - `only_on_device` chunked at cap 300, 600 and 900 characters
  - optional `only_in_cloud` single-shot, which sends the synthetic notice to Google
- **Metrics** (`src/core/evalscore.ts`):
  - recall: labels covered by an accepted step's evidence span, divided by the number of labels;
  - verifier pass rate: supported steps divided by all proposed steps;
  - number of weak-quote steps (F1 check);
  - per-chunk and total latency, as reported by the adapter;
  - origin per step, from `inferenceSource`.
- **Chunk cap:** chosen from these results (best recall at acceptable total latency). Until then the default is a provisional 600 (`DEFAULT_CHUNK_CAP` in `src/core/chunk.ts`).

## Results
_Pending owner run._
