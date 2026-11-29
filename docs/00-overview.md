# 00 Overview

**AccessBridge Edge** turns a notice (a flyer, a screenshot, a PDF, a message or a voice note) into clear spoken steps. Each step is linked to the exact sentence it came from. It is for blind and low-vision people, and for anyone a notice fails.

- **Problem:** a sighted person glances at a flyer and knows what to do. A screen reader meets an image and says nothing. And an AI summary can quietly drop a fee or invent a deadline.
- **Approach:**
  - On-device AI first, through Firebase AI Logic hybrid inference.
  - Plain code then checks every step against the notice. The AI proposes; code decides.
  - Nothing leaves the device without the user agreeing.
  - Without AI or a connection, Basic reading still finds every date, amount and link.
- **Screens:**
  - `/` landing;
  - `/app` workspace (the installed app opens here);
  - `/how-we-check` with the keyboard shortcuts.
- **Status (29 Nov 2026):** v1.0 is live at https://accessbridge-ai-rho.vercel.app. Native Android and iPhone apps and WhatsApp are planned, not built.
- **Where the evidence is:** each claim in the README traces to `docs/06-testing-and-evidence.md` and `docs/engineering/EVIDENCE_REGISTER.md`.
