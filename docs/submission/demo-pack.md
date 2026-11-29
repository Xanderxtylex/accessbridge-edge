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
TRIAL_RESULTS_PLACEHOLDER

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
