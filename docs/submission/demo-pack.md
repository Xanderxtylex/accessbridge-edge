# Demo pack: AccessBridge Edge video

Every notice here is synthetic. Every result in the video comes from a real run on the live site (https://accessbridge-ai-rho.vercel.app), deployment `dpl_GFwT…`. The expected results below were seen in trial runs on 30 Nov 2026 with Chrome's real built-in model, using the dedicated test profile on the owner's PC. They are what to expect, not guarantees: the on-device model can be slow or stall.

## The notices

### Notice A: the sample flyer (built into the app)
Choose **Try a sample flyer** in `/app`. The image is `public/samples/lagoon-city-registration-flyer.png`.

> LAGOON CITY UNIVERSITY. Office of the Registrar · 100 Level Registration
> - All 100-level students must complete online registration on the student portal by 24/01/2027.
> - Students must pay the acceptance fee of ₦30,000 at the bursary before registering.
> - Students admitted on the State Merit Scholarship are exempt from the acceptance fee.
> - Every student must upload a passport photograph and the O-level result to the portal.
> - Late registration closes on 31/01/2027 with a late fee of ₦5,000.
> - Enquiries: registry@lagooncity.example

### Notice B: the demo notice (paste as text)
Also in `artifacts/video/scripts/notices.mjs`. No other numeric date in it can be read only one way, so 03/12/2026 stays ambiguous.

```
NORTHGATE COMMUNITY CENTRE: ADULT LITERACY CLASSES (SYNTHETIC SAMPLE)
Everyone who wants a place must register at the front desk by 03/12/2026.
Each learner must pay a materials fee of ₦3,000 when registering.
Learners over 60 are exempt from the materials fee.
Bring one passport photograph and a copy of your ID to registration.
Classes take place every Saturday at 10:00 A.M. in Room 4.
The start date for classes will be announced later.
Questions: learn@northgate.example
```

Questions for "Ask about this notice":
- Answered: **Where do the classes take place?**
- Not in the notice: **Is there parking at the centre?**

## Moments and expected results
Seen on the live site on 30 Nov 2026 (00:00 to 00:30 WAT), with Chrome 158's real on-device model in the test profile, unless stated otherwise.

| Moment | Notice and clicks | What appeared | Reliability |
|---|---|---|---|
| (a) Flyer photo read on the device | Notice A: **Try a sample flyer** | "This device's AI read the text in “sample flyer”." The image was read by Chrome's on-device model, not Tesseract, in 39 to 43 s | 3 of 3 runs. It misread "LAGOON" as "LAGON" once |
| (b) On-device checklist, 6+ steps, deadline and fee chips | Notice A, **Run on: Automatic**, **Make my checklist** | Trial: 7 steps, first after 12.7 s, done in 85 s. Take A1 (in the video): 6 steps, first after 20.9 s, done in 74 s. Step 1 "Deadline 24/01/2027", step 2 "Fee ₦30,000". 0 `generateContent` requests | Finished 3 of 4 runs. One run (the S7 attempt) stalled after 1 step and the watchdog offered the cloud |
| (c) Ambiguous-date warning | Notice B pasted, **Automatic**, **Make my checklist** | Step 1 "Register at the front desk." with "Deadline 03/12/2026" and "This date could mean 3 December 2026 or 12 March 2026, confirm with the issuer." After 9 to 12 s | 2 of 2 runs. Both stalled after 1 to 2 steps, so the video uses only step 1 |
| (d) "What the notice doesn't say" | Notice B in the **cloud** (S9) | On-device sentence mode never fills this section; only cloud runs do (`src/core/sentences.ts`, `verify.ts`). Expected from the cloud: the start date "will be announced later" | Needs the owner's cloud run |
| (e) Ask about this notice | After (b): "Where do I pay the acceptance fee?" and "Is there parking on campus?" | "Pay the acceptance fee at the bursary before registering." with "Answered on this device", "Found in your notice" and the quote. Then "The notice doesn't say. Check with whoever sent it." | 2 of 2 runs. 8 to 18 s per answer |
| (f) Offline Basic reading of a photo | Playwright Chromium (no on-device model), Offline reading downloaded, offline, **Photo** with `artifacts/video/s8-flyer.png` (synthetic, large print, amounts written "NGN 45,000"), **Make my checklist** | Basic reading lists 15/01/2027, 22/01/2027, 29/01/2027, NGN 45,000, NGN 2,000, NGN 5,000 and hostels@lagooncity.example. 2.0–2.1 s from photo to list, normal CPU | 3 of 3 checks found every item (30 Nov, 13:20 WAT). The sample flyers with "₦" failed: offline text recognition doesn't read "₦" reliably (₦30,000 missed; on the hostel flyer, ₦2,500 was read as "§2,500") |
| (g) Cloud run with the consent dialog | Microsoft Edge (no on-device model), Notice B, **Automatic**, **Make my checklist**, **Send to cloud** | Edge shows "Not available on this device. We'll ask before using the cloud." Then the "Send to the cloud?" dialog | Owner only. App Check refuses automated browsers |

Automated Chrome has no speech voices, so Read all aloud says "No speech voice is available on this device." S7 is recorded in the owner's normal Chrome.

## Pre-flight checklist (2 minutes)
1. **Clock:** run `Get-Date`. Record before 17:00 WAT on Mon 30 Nov so there is time to upload.
2. **Power and sleep:** keep the charger plugged in. Turn on Do Not Disturb (Windows: Focus) so no notifications appear on screen.
3. **Close everything else:** other browsers, chat apps, mail and any window showing an email address, a key or a token. Hide desktop icons if the desktop shows.
4. **Chrome:** use Chrome on this PC (Chrome 158). Check `chrome://on-device-internals` once. The model should be ready. Don't show this page on camera.
5. **Live site:** open https://accessbridge-ai-rho.vercel.app/app. Under **Run on**, the status line should say "Ready on this device".
6. **Zoom:** 100% (Ctrl+0). Window maximised at 1920×1080.
7. **DevTools (S4 only):** F12, then the Network tab, then type `generateContent` in the filter box. Clear the log. Dock it at the bottom.
8. **Offline reading (S8):** under Display, choose **Download offline reading (8.2 MB)** while online. Wait for "Offline reading is ready on this device."
9. **Sound:** turn the volume to a normal level for Read all aloud. Mute every other app.
10. **Never on screen:** `.env.local`, the Firebase console, Vercel settings, the Google account menu, and any email address.

## S9: the owner clip (cloud, needs a human)
App Check (reCAPTCHA Enterprise) refuses automated browsers, so a person has to click through this scene. Claude starts the screen recording and tells you when.

**Why Microsoft Edge and "Automatic", not Chrome and "Cloud":** the "Send to the cloud?" dialog appears only when Run on is **Automatic** and the browser can't run an on-device model (`src/core/router.ts`). Choosing **Cloud** is itself the user's choice, so no dialog appears. On this PC, Chrome has the on-device model, so Automatic would run on the device. Microsoft Edge has no on-device model. On 30 Nov, the live site in Edge showed: "Not available on this device. We'll ask before using the cloud." So in Edge, Automatic shows the real consent dialog, and Send to cloud makes a real cloud run.

1. Open https://accessbridge-ai-rho.vercel.app/app in **Microsoft Edge**, maximised. If the profile button or a tab shows your name or email, use an InPrivate window (Ctrl+Shift+N) instead.
2. Paste **Notice B** into the notice box.
3. Check that **Run on** is **Automatic** and the line under it says "Not available on this device. We'll ask before using the cloud."
4. Choose **Make my checklist**.
5. The **"Send to the cloud?"** dialog appears. Wait two seconds so it shows clearly, then choose **Send to cloud**.
6. Wait for the steps. Each should say **Made in the cloud**. Scroll slowly through the steps to **What the notice doesn't say**, then stop.
7. Type `done` in the Claude chat.

If App Check refuses (a message about App Check appears), choose **Make my checklist** and **Send to cloud** once more. If it still fails, say so. Claude will not fake this scene.
