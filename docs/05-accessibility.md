# 05 Accessibility

**Users:** blind and low-vision people, using screen readers, magnification, high contrast or large text. **Not yet tested with these users.** Automated checks are a supplement, not proof of conformance.

## What is built
- **Structure:** one h1 per page, landmarks and a skip link. The notice box is reached within 3 Tab presses from the skip link (e2e test).
- **Results:**
  - Focus moves to "Your checklist" when the first steps arrive.
  - Polite announcements: "Checklist ready: 7 steps, 1 to check", and "Step 3 ready: …" as each step lands.
  - Steps are an ordered list. Each step is announced as "Step n of N, action", followed by its chips and status words.
- **Status:** never colour alone (icon plus word). Normal and high-contrast themes are both checked by axe.
- **Dialogs:** they trap focus, close on Escape and return focus. The title is focused first, so no action such as "Send" is pre-selected. Dialog choices have equal width on phones.
- **Targets and type:** targets are at least 48 px, primary buttons 56 px on touch widths. Text size scales the whole type and space system (Normal, Large, Extra large). Atkinson Hyperlegible Next, designed for low-vision readers.
- **Motion:** one easing curve, all motion off under `prefers-reduced-motion` and under the app's own "Reduce motion" setting (guard-tested).
- **Read aloud:**
  - Previous / Play-Pause / Next, Repeat and speed; local voices preferred.
  - Shortcuts Alt+Shift+K/J/L/R/,/. are listed under Help. A modifier is used because screen-reader browse modes use single letters.
  - **Not tested with NVDA or JAWS** (no screen reader in CI). The reasoning is in `src/app/_components/reader-state.ts`.
- **Offline:** Basic reading works with no AI and no connection.

## Automated guards (`tests/e2e/guards.spec.ts`, `scripts/ui-guards.mjs`)
- **Checks:**
  - banned developer words in the default view;
  - no sideways scroll at 320 px;
  - one primary button;
  - targets of 48 px or more;
  - no literal colours or sizes outside the tokens;
  - motion off when reduced;
  - axe with zero serious or critical issues.
- **Coverage:** 5 screens × 3 widths × 2 contrasts.
- **Proof:** each guard is proven by an injected violation.
