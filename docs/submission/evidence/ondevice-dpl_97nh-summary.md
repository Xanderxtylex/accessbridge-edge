# On-device smoke on `dpl_97nhwKtryBxd3qQgstuqWKhzCfiW`: summary (28–29 Nov 2026)

- **Setup:**
  - Real Chrome 157 built-in model, dedicated test profile, alias `accessbridge-ai-rho.vercel.app`.
  - Sentence mode, which is now the on-device default.
  - Driven by `npm run smoke:ondevice -- --grep …`.
- **Result files:** each passing run wrote its own file, listed in the table. Failed runs write no file, so their outcome is recorded only here.

| Run | Notice | Processing | Outcome | Steps on device | Cloud requests | Duration | File |
|---|---|---|---|---|---|---|---|
| Suite (1st test) | registration | Auto | PASS | 9 (previous production: 2) | 0 | 130.6 s | `ondevice-2026-11-28.run2.md` |
| Suite (2nd test) | registration | On this device only | **TIMEOUT** at 10 min, at "Checked sentence 4 of 9" | — | 0 | > 600 s | (none) |
| Alone | registration | On this device only | PASS | 9 | 0 | 200.5 s | `ondevice-2026-11-28.run3-deviceonly.md` |
| Alone | hostel | Auto | **TIMEOUT** at 10 min | — | 0 | > 600 s | (none) |
| Alone | lost wallet | Auto | PASS | 3 | 0 | 43.5 s | `ondevice-2026-11-28.run3-lost-wallet.md` |
| Alone | contradictory | Auto | **HUNG**: stayed on "Analysing your notice on this device" with no sentence finished. It outlasted the 180 s per-prompt timeout and Playwright's own timeouts; the run ended after 1.4 h | — | 0 | — | (none) |

Also from smoke:prod (`smoke-dpl_97nh….md`): offline Auto on the hostel notice PASSED in 3.3 min in one run, and timed out at 420 s at sentence 9 of 13 in the next.

## What this shows
- **Recall:** when a run completes, sentence mode finds many more steps on device than before (registration: 9 against 2).
- **Privacy:** every run made 0 cloud requests.
- **Reliability is the open problem.** On this PC, latency varies a lot between runs, from about 15 s to more than 150 s per sentence:
  - A run that comes after another model-heavy run in the same browser launch is often far slower.
  - One run hung completely. The 180 s timeout did not fire, so the page's main thread or Chrome's model process was likely stalled.
  - The cause is **not isolated**. The 32-minute eval kept about 20 s per sentence in a single page.
- **Needs a human check:** a run on the owner's own Chrome, outside automation, to see whether this is specific to the automated profile.
