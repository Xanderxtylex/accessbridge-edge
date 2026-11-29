# System architecture

AccessBridge turns a notice into an ordered checklist. Every step must point to the sentence in the notice that it comes from. **The AI proposes and deterministic code decides.** Model output is untrusted. Only `src/core/verify.ts` assigns evidence status, and the origin of each step comes only from the SDK's `response.inferenceSource`.

```mermaid
flowchart LR
  U[Student: pastes notice] --> R{"ModalityRouter<br/>src/core/router.ts"}
  R -- "device ready" --> D["Chunker<br/>src/core/chunk.ts"]
  D --> FD["Firebase AI Logic<br/>ONLY_ON_DEVICE / PREFER_ON_DEVICE<br/>Chrome built-in model"]
  R -- "user agreed to cloud" --> FC["Firebase AI Logic<br/>ONLY_IN_CLOUD<br/>Gemini + App Check"]
  R -- "no device and no consent" --> C["Ask first<br/>(disclosure + confirm)"]
  C -- "Send" --> FC
  FD --> P["parse + schema<br/>src/ai/parse.ts"]
  FC --> P
  P --> M["merge per-chunk proposals<br/>(runtime origin per step)"]
  M --> V["verifier on FULL notice<br/>src/core/verify.ts + support.ts"]
  V --> UI["Checklist: status, origin,<br/>evidence highlight, gaps"]
  UI -- "Re-check missing items<br/>(explicit, gap chunks only)" --> FC
```

## Where Firebase AI Logic is called
- `src/ai/firebase.ts`:
  - `getModel()` calls `getAI` and `getGenerativeModel`, with `mode` set to an `InferenceMode` and App Check set up with `ReCaptchaEnterpriseProvider`.
  - `prepareDeviceModel()` calls `initializeDeviceModel`, always inside a user click.
  - `createFirebaseProvider().analyse()` calls `generateContent` and reads `response.inferenceSource`.
- `src/workflow/analyse.ts`: `analyseNotice()` runs the notice single-shot or chunk by chunk. `recheckGaps()` sends only the chunks tied to gaps.

## Routing policy (`route()` in `src/core/router.ts`)
| Processing choice | Device model | Online | Cloud consent | Path | What the user is told |
|---|---|---|---|---|---|
| Auto | ready / downloadable | yes | no | `ONLY_ON_DEVICE`, chunked | Stays on this device |
| Auto | ready / downloadable | yes | yes | `PREFER_ON_DEVICE`, chunked | May use the cloud if this device can't |
| Auto | ready | no | any | `ONLY_ON_DEVICE`, chunked | Offline, so it runs on this device |
| Auto | none | yes | no | ask first | Notice and confirmation before anything is sent |
| Auto | none | yes | yes | `ONLY_IN_CLOUD` | Sent to Google's cloud |
| Auto | none | no | any | blocked | Offline and no device model; nothing sent |
| On this device only | ready / downloadable | yes | n/a | `ONLY_ON_DEVICE`, chunked | Stays on this device |
| On this device only | none | any | n/a | blocked | "Not supported on this device" |
| Cloud only | any | yes | n/a (the choice is the consent) | `ONLY_IN_CLOUD` | Persistent notice: sent to Google's cloud |
| Cloud only | ready | no | n/a | offer "Run on this device?" | Explicit action; the notice stays on the device |
| Cloud only | none | no | n/a | blocked | Offline; nothing sent |

After a failure, `recoveryFor()` only ever *offers* a next step:
- A cloud network failure with a ready device offers "Run on this device?".
- A device failure while online offers the cloud, behind the same disclosure.

Nothing is retried automatically.

## SDK facts this design depends on (firebase 13.4.0, `@firebase/ai`, read from the installed source)
- **`PREFER_ON_DEVICE` falls back to the cloud silently** when `isAvailable()` is false. So the product uses it only after the user has agreed to cloud fallback.
- **With no `LanguageModel` global, the SDK sends even an `ONLY_ON_DEVICE` request to the cloud.** `callCloudOrDevice` has no Chrome adapter in that case. The adapter therefore refuses device-only requests itself when `LanguageModel` is absent (`src/ai/firebase.ts`).
- `initializeDeviceModel()` must run after a user interaction. Calling `generateContent` before the model is ready falls back to the cloud in `PREFER_ON_DEVICE`, and throws in `ONLY_ON_DEVICE`.
- The Chrome adapter's `SUPPORTED_MIME_TYPES` are `image/jpeg` and `image/png` (relevant to image input).

## Trust layers (`src/core`)
1. Schema parse of the model output (`src/ai/parse.ts`, zod). This step fails closed.
2. `verify.ts`:
   - the quote is located in the notice (with an offset map back to the original text);
   - dates, amounts and links are checked against the quote;
   - mandatory wording, conflicts, omissions and instruction-like text are flagged.
3. `support.ts` (finding F1):
   - **Quote support:** at least 50% of the step's key terms must appear in the quote. Otherwise the step shows "Quote may not support this step" and goes to Needs review.
   - **Condition check:** an "Applies if" condition must come from one conditional clause of the notice, with at least 75% term coverage. Otherwise it is dropped.
   - **Follow-up questions:** AI questions that aren't about completing a step are moved to a collapsed list.
4. The user's own confirmation, one tick per step. Nothing else sets it.

Chunks are sentence-aligned, and each keeps its offset into the original notice. Each chunk's tasks get namespaced ids and keep the runtime origin of the chunk that produced them. The merged plan is verified once, against the **full** notice, so omissions and conflicts are computed across chunk boundaries.

## Channels
- **Web (this repo):** the hybrid path. On-device when possible; cloud only with disclosure and consent.
- **WhatsApp (planned, credentials-gated):** a server-side cloud channel. It is not on-device and is documented as such.
- **Android (planned, device-gated):** Firebase AI Logic hybrid with the same conformance contract (`fixtures/conformance/`).
- **iOS:** plan only (`docs/ios-plan.md`).

## Update, 29 Nov 2026 (v1.0)
- **Routes:**
  - `/` is the landing page (server-rendered, minimal JS).
  - `/app` is the workspace (`src/app/_components/Workspace.tsx`).
  - `/how-we-check` is the help page.
  - The PWA `start_url` and the share target point to `/app`. The service worker caches pages per path.
- **On-device sentence mode is the default.**
  - Code picks the candidate sentences; one prompt is sent per sentence.
  - Steps are verified against the whole notice after every sentence and shown progressively.
  - A 60 s watchdog resets the device session once; on a second stall it stops and offers the cloud (with consent) or Basic reading (`src/workflow/analyse.ts`).
- **Design system:**
  - `src/app/tokens.css` is the only home of literal colours and sizes.
  - `src/app/copy.ts` holds every user-facing string.
  - `src/app/_ui/ui.tsx` holds the base components.
- **Voice:** read aloud (`ReaderBar`), and Ask about this notice (`src/core/ask.ts`, checked by code).
