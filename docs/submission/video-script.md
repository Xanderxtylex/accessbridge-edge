# Video script: AccessBridge Edge (at most 2:55, English)

Every result shown is a real run on the live site (https://accessbridge-ai-rho.vercel.app). "Sped up" is shown wherever time is compressed. S1 is labelled "Illustration". Times are targets. The final cut fits the footage to the narration and never cuts a step mid-appearance.

| Scene | Target | On screen | Voiceover |
|---|---|---|---|
| S1 | 0:00–0:15 | A synthetic flyer in a plain chat-style frame (no WhatsApp branding). Caption: Screen reader: "Image." Label: "Illustration" | This is how most notices reach people. As a picture, in a group chat. A screen reader looks at it and says one word. Image. |
| S2 | 0:15–0:30 | The same flyer, then a blurred generic summary | AI can summarise it. But a blind reader has no way to check whether that summary dropped a fee, or got a deadline wrong. |
| S3 | 0:30–0:45 | The live landing page, slow scroll | AccessBridge Edge turns any notice into spoken steps, each tied to the exact words it came from. And it runs on your own device whenever it can. |
| S4 | 0:45–1:20 | /app, Try a sample flyer, text read on the device, Run on Automatic, Make my checklist. Step 1 arrives in real time, the rest "Sped up". DevTools Network filtered to generateContent stays empty | The photo is read right here. Then Chrome's built-in Gemini Nano, through Firebase AI Logic, checks the notice one sentence at a time. The first step is ready in about sixteen seconds. And the network panel stays empty. Nothing went to the cloud. |
| S5 | 1:20–1:45 | Show where it says this (highlight), the ambiguous-date warning, What the notice doesn't say | The AI only suggests. Code checks every step against the notice, and shows you the sentence behind it. When a date could mean the third of December or the twelfth of March, it tells you, instead of guessing. When something isn't in the notice, it says so. |
| S6 | 1:45–2:00 | Ask about this notice: one answered question with its quote, one "The notice doesn't say" | You can ask questions. Every answer comes with the sentence it's based on. If the notice doesn't say, neither does AccessBridge. |
| S7 | 2:00–2:10 | Read all aloud, started with a keyboard shortcut | Every step can be read aloud, with full keyboard control. |
| S8 | 2:10–2:22 | Offline, a photo, Basic reading | No connection? It still reads the notice on your device, and finds every date, amount and deadline, in about three seconds. |
| S9 | 2:22–2:35 | Owner clip: Run on Cloud, Make my checklist, the consent dialog, Send to cloud, steps marked "Made in the cloud" | The cloud is there when you choose it, and it always asks first. Every step shows where it was made. |
| S10 | 2:35–2:50 | architecture-1080p.png, then numbers-1080p.png, then the landing page with the URL | Asked one sentence at a time, the on-device model found twenty of twenty steps. Asked all at once, it found four. AccessBridge Edge. Notices you can hear, and trust. |

## Edit notes
Filled in during production. They record each retry, substitute and narration change, and the reason for it.

- **S4 narration changed:** "The first step is ready in about sixteen seconds" became "In this run, the first step was ready in about twenty seconds". The filmed run (take A1) took 20.9 s. The 16.5 s figure in the evidence comes from a different run.
- **S4 timing:** the photo read (39.5 s) is sped up 10× and labelled. The wait for step 1 plays in real time with a timer. Steps 2 to 6 are sped up 8× and labelled.
- **S5:** the highlight is from take A1. The date warning is from take B (Notice B, on the device; the run stalled after step 1, which is not shown as complete). "What the notice doesn't say" comes from the owner's cloud clip, because on-device runs never fill that section.
- **S6:** the waits are sped up 3× and labelled. The answers are shown in real time.
- **S7 dropped.** Chrome on this PC (both the owner's normal profile and automation) reports "No speech voice is available on this device", so Read all aloud can't be filmed speaking. Stand-in audio would show a feature doing something it didn't do here, so the scene and its narration are cut. The video has no claim about speech.
- **S3:** the landing page is shown as a smooth pan over a full-page screenshot of the live page. Live scrolling captures tore.
- **Discarded:** take A2 and the first loopback recordings. They captured the owner's own screen and system audio while the owner was using the PC. They were deleted unused.
- **S8 retaken** with a large-print synthetic flyer (`artifacts/video/s8-flyer.png`, amounts written "NGN 45,000"). The take found every item (3 dates, 3 fees, 1 email; `missing: []`) in 3.2 s, in real time, not sped up. **The narration changed** to "No connection? It still reads the photo on your device, and lists every date, fee and link in it, in about three seconds." This is only true because this take showed every item.
- **S9:** owner recording, Microsoft Edge InPrivate, 327–362 s, sped up 2.5× and labelled. Excluded: the Windows clipboard history panel (294–310 s), an Internet Download Manager pop-up, and the terminal. The owner recording's audio was deleted unheard: it held other system sound, not the app.
- **S5 "What the notice doesn't say":** owner recording, 386–391 s, real time.
- **Final lengths:** Gemini (Sulafat) 2:35.9, Windows (Zira) 2:39.3.
- **S7 restored (30 Nov, 14:40 WAT), Gemini version only**, after the read-aloud fix (`3c31c1c`, deployed `dpl_2LhF…`). It was recorded by the owner in normal Chrome: Try a sample notice, Make my checklist, Alt+Shift+K (`owner-s7.mkv`, 116.5–131 s). The audio is the app's real speech, captured from system output; the recording was silent outside 121–162 s. The checklist on screen is the labelled sample ("Sample, not a live AI answer").
- **Final:** `accessbridge-edge-demo-gemini.mp4` 2:50.4 with S7. The earlier cut without S7 is kept as `accessbridge-edge-demo-gemini-noS7.mp4` (2:35.9). The Windows Zira version was not re-rendered (2:39.3, no S7).
- **Re-edit (30 Nov, 15:10 WAT): step 3 removed from view.** In take A1, step 3 "Do not pay the acceptance fee." was marked "Found in your notice" with no flag, so the take never shows a warning for it. S4 now ends at A1 123.5 s, before the scroll that would show it. S5's highlight is cropped to step 2's card (A1 126.2–130.5 s, crop x 0–1030, y 440–830) and ends before the scroll to Ask. S6 starts at A1 132.5 s. A 1-fps frame scan confirmed step 3 is never on screen. The numbers slide now shows the latest gate: 268 unit, 83 end-to-end. **Final Gemini cut: 2:48.2.**
