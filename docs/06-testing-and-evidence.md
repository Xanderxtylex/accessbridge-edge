# 06 Testing and evidence (measured numbers only)

Every number below links to a file in `docs/submission/evidence/`, with its date and limits. Claims are tracked in `docs/engineering/EVIDENCE_REGISTER.md`.

## The gate: `npm run verify`
The gate runs in this order:
1. types;
2. lint;
3. UI guards (static, with a self-test);
4. unit tests;
5. build plus the per-route JS budget;
6. the secret scan of the build output and the full git history (with a self-test);
7. end-to-end tests (desktop and Pixel 7 emulation);
8. `npm audit --omit=dev`.

**Latest gate:** `verify-3c31c1c.txt` (30 Nov, after the owner-approved read-aloud fix), exit 0: **268 unit**, **83 e2e**, 0 vulnerabilities. Freeze gate: `verify-fa28244.txt`, 262 unit, 83 e2e.

## On-device (Chrome 157's real built-in model, dedicated test profile, one PC)

| Measure | Result | Source |
|---|---|---|
| Eval, 4 synthetic notices, Auto, 28 Nov: recall vs hand labels | Sentence mode **20/20**, in parts 8/20, single prompt 4/20 (one run per cell) | `05-on-device-eval.md`, `eval-2026-11-28.json` |
| Eval, total time | Sentence 556 s, in parts 955 s, single 411 s (single had 1 timeout) | same |
| Cloud requests during on-device runs | **0** in every eval and smoke run | same; `ondevice-2026-11-29.md` |
| Live site, 29 Nov: registration notice, Automatic | **9 steps**, first after **16.5 s**, done in **145.4 s**, 0 cloud requests | `ondevice-2026-11-29.md` |
| Same, This device only | 9 steps, first after 16.4 s, done in 128.1 s | same |
| Same notice before sentence mode, 28 Nov | 2 steps in 65 s | `ondevice-2026-11-28.run1.md` |
| Reliability, 29 Nov | Hostel: 6 steps, then the watchdog fired (offered cloud or Basic reading). Lost wallet: the watchdog fired with no steps. Contradictory: the browser page closed mid-run | `ondevice-2026-11-29.md`, register R22 |

## Cloud (Gemini through Firebase AI Logic)
- **Human checks:**
  - 28 Nov, owner, normal Chrome, earlier build `dpl_9ekJ…`: "In the cloud … **6,329 ms**" (R18).
  - 28 Nov, owner, earlier build: `generateContent` 200 in 2,587 ms (R11).
- **Automation:** App Check (reCAPTCHA Enterprise) refuses automated browsers (exchange 403), so the app fails safely. This is recorded as **not verified by automation**, never as a pass.
- **Cloud fallback** to a second Gemini model: unit-tested with a mocked SDK only.

## Offline and performance
- **Offline Basic reading, photo → facts: about 2 s** on a desktop processor slowed four times to mimic a budget phone (CDP 4× CPU throttling, 360×640 window, offline, 0 cloud requests).
  - **Headline source:** three runs on their own (`--workers 1`, nothing else running), 29 Nov 23:54 WAT: **1,979, 1,904 and 1,916 ms**; OCR 1,671–1,773 ms (`lowend-offline-basic-standalone-2026-11-29.json`).
  - The first recorded run (28 Nov) took 2,963 ms.
  - Inside the parallel e2e gate, which shares the CPU, the same test took 4.4–10.1 s across 12 runs (6.3 s in the release gate). `lowend-offline-basic.json` is rewritten by every gate run, so it holds the latest gate run, not the headline.
  - **Limit:** the test checks that Basic reading appears, not which facts were found. On 30 Nov, an unthrottled offline run on the same flyer missed the ₦30,000 fee (text recognition misread it) (`docs/submission/demo-pack.md`).
- **Offline reading download:** **8,241,862 bytes** (one OCR core + English data + worker + PDF worker), measured in the browser (`offline-reading-download.json`).
- **Up-front JS, gzip:** `/` 184.9 KiB, `/app` 201.7 KiB (`js-budget.json`). Budgets: 190 and 210 KiB.
- **Lighthouse mobile on the live alias** (simulated slow 4G, 4× CPU, single runs): see `lighthouse/`.
  - Performance `/` **78–85**, `/app` **73–77** (`dpl_Fs5q`, `dpl_GFwT`, 29 Nov).
  - Accessibility 100, best practices 100.
  - The 95 target for `/` is **not met**. The remaining cost is React hydration and an LCP render delay.

## UI
- **Before and after:** 26 → 28 screenshots of every state at 1280 and 390 px (`artifacts/ui-audit/`).
- **Developer-language strings:** 93 → 1 (the intended footer).
- **Phone result page height:** 10,193 px → 2,391 px.
- **Review:** `docs/ui-review.md`.
