# Future build roadmap (not built; no claims)

Nothing in this file exists in the product. Each item gives its constraints so a later build starts from facts.

## 1. Testing with blind and low-vision users (first, once the product is complete)
- **No user study has happened.** Nothing may claim one.
- **Plan:** test the finished product with blind and low-vision users, starting in Nigeria.
  - Get informed consent and an accessible consent process, and collect no notice content.
  - Pre-register the tasks, for example "find the fee and the deadline in this flyer".
  - Report measured outcomes only: task success, time, errors, the System Usability Scale, and participants' own words, with their permission.
- **Manual screen-reader passes come before that study:** NVDA and JAWS on Windows, TalkBack on Android, and VoiceOver on iOS and macOS.

## 2. Multilingual support
- **At launch:** English only, for the UI, prompts and output.
- **Later:**
  - instruction text in Nigerian Pidgin, Yoruba, Hausa and Igbo first, then other languages;
  - evidence quotes stay in the original language of the notice;
  - the verifier keeps working on the original text.
- **Constraints:**
  - The on-device model's languages: Chrome's Prompt API takes `expectedInputs` and `expectedOutputs` language lists. Check what it supports at that time.
  - Local OCR needs a language data file for each language.
  - Speech voices need to be available locally for each language.
  - The verifier's English cue lists (negation, conditions, deadlines) would need per-language equivalents.

## 3. Opt-in "detect notice-like images as they arrive"
- **Idea:** when a new image arrives, for example a WhatsApp flyer, offer to read it. Only with explicit opt-in.
- **Constraints, and why it is not built:**
  - On Android, this would need broad access: an accessibility service, a notification listener, or broad media/storage permissions. The share sheet already covers the use case without that.
  - Google Play restricts AccessibilityService use to apps whose main purpose is helping users with disabilities, and requires a prominent disclosure and consent. Notification-listener access is also sensitive.
  - iOS does not allow an app to watch other apps' content.
  - The web cannot do this at all.
  - **Minimum bar:** off by default; processing on the device only; a clear indicator while it is active; no storage of images; easy revocation. Plus store-policy review before release.
- **Current product:** uses only user-initiated input. That means share sheets (Web Share Target, Android share intent, iOS share extension), pickers, paste and the camera.

## 4. Other candidates
- **Base edition:** merge the base AccessBridge edition into Edge, which is the main line.
- **Better local OCR for low-quality photos:** for example deskew and contrast normalisation before Tesseract.
- **WhatsApp channel production readiness:** a verified business number, and a Meta app review where required.

## 5. Opt-in, provider-agnostic interface for privacy-vetted third-party models (not in this release)
- **What:** an `InferenceProvider` adapter that a deployment could point at a non-Google model only after a privacy review. The review covers data retention, training use, region, and a DPA.
  - It would be off by default and named in the consent text before any notice is sent.
  - Steps from it would carry the same per-step origin and model labels.
- **Why not now:**
  - Notices can hold personal and financial details. A second provider widens where that text could go, and the review cannot be done properly before the contest deadline.
  - The contest scores the Firebase AI Logic integration.
- **This release:** the cloud fallback uses only a second Gemini model through Firebase AI Logic (see `src/ai/firebase.ts`). It never falls back to any non-Google provider.

## 6. One verifier core in Rust (after the contest)
- **Today:**
  - The verifier lives in TypeScript (`src/core/`), and the native apps need it too. Separate Kotlin and Swift copies would have to stay in step with the TypeScript, which is a correctness risk for the component that decides evidence status.
  - The conformance fixtures in `fixtures/conformance/` are the shared contract.
- **Plan:**
  - Write a single Rust core: sentence analysis, claim extraction, quote location and verification.
  - Compile it to WASM for the web, and to native libraries for Android (JNI) and iOS (a static library through a C ABI).
  - Run the same conformance fixtures against every build.
- **Not in this release.**
