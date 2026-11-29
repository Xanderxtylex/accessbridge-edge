# UI review: design laws, copy deck and owner findings

**What was reviewed:** build `604d5fb` and later. Every "after" screenshot in `artifacts/ui-audit/after/` (14 states × 1280/390) was looked at. Side-by-side comparisons are in `artifacts/ui-audit/compare/`.

**Screens:**
- **L**: landing `/`
- **W**: workspace `/app`, including its dialogs
- **R**: results, including stall, cancel and mixed
- **B**: Basic reading
- **H**: `/how-we-check`

**Legend:** ✓ pass · ◐ partly · ✗ not met.

## Design laws

| # | Law | L | W | R | B | Notes and changes |
|---|---|---|---|---|---|---|
| 1 | One job per screen; one filled primary in view | ✓ | ✓ | ✓ | ✓ | Guard `primaryButtons` on 5 screens × 3 widths × 2 contrasts. Once a result exists, "Make my checklist" turns secondary, so "Read all aloud" is the one primary. Inside a dialog, only the dialog's primary counts. |
| 2 | Hierarchy by type and space, not boxes; cards only for real units | ✓ | ✓ | ✓ | ✓ | All fieldset borders and nested cards are gone. Cards remain only for steps, facts and saved items. Notes use one left rule. |
| 3 | Space from one scale | ✓ | ✓ | ✓ | ✓ | `--s-1…--s-8` (4–64) in `tokens.css`. The static guard bans literal sizes. |
| 4 | Say it once | ✓ | ✓ | ✓ | ✓ | One privacy line under "Run on", which changes with the choice. One trust line under the results. The long disclaimer is now one line plus "How we check". A left-out sentence is listed once, under "Also in your notice". |
| 5 | Summary first, detail on request | — | ✓ | ✓ | ✓ | Summary: "7 steps · 7 found in your notice". Timings, model, method, check rules, issue codes and browser sit under a collapsed "Technical details". |
| 6 | No dead ends | ✓ | ✓ | ✓ | ✓ | Every state offers a fix on the same screen and keeps the notice: empty input, error, offline, device unavailable, cloud declined, stalled device, cancelled run. |
| 7 | At most three visible buttons in a row | ✓ | ✓ | ✓ | ✓ | Largest row: Make my checklist / Cancel / Read without AI. |
| 8 | Targets ≥ 48 px; primary 56 px on touch | ✓ | ✓ | ✓ | ✓ | Guard `smallTargets` (inline sentence links excused, per WCAG 2.5.8). Primary buttons are 56 px and full width below 640 px. |
| 9 | One grid: 1120 landing, 760 workspace; labels above controls | ✓ | ✓ | ✓ | ✓ | `--width-landing`, `--width-workspace`, and `--width-text` (680) for landing text. |
| 10 | Familiar patterns | ✓ | ✓ | ◐ | ✓ | ARIA tabs (arrows, Home, End), and disclosures with a chevron plus "Show"/"Hide". The whole segment of the "Run on" control is clickable. **Step cards are not whole-row clickable**: they hold two different actions (show evidence, mark done), so each keeps its own control. |
| 11 | Honest feedback | ✓ | ✓ | ✓ | ✓ | Press scale is 0.98 over 80 ms. Progress shows in the button ("Checked 3 of 9 sentences"). Steps appear and are announced as they arrive. Toasts confirm the calendar file and saved items. |
| 12 | Calm motion; off under reduced motion | ✓ | ✓ | ✓ | ✓ | One curve. Durations 80/120/180/200 ms. The guard proves zero transition and animation time under `prefers-reduced-motion` and under the app's "Reduce motion" setting. |
| 13 | Text budget | ✓ | ✓ | ◐ | ✓ | Headings are 2–5 words, in second person and sentence case. **Verifier warnings are long full sentences.** They are plain and specific, but longer than the budget. |
| 14 | One copy file | ✓ | ✓ | ✓ | ✓ | `src/app/copy.ts`. **Exception:** verifier, router and error messages come from `src/core` and `src/ai`, because they are part of the checked output. |

## Copy deck (as specified unless noted)

**Landing:**
- ✓ Title, subtitle, primary and secondary buttons.
- ✓ "Try a sample notice" opens `/app?sample=flyer`. The flyer is read by real local OCR.
- ✓ The problem, How it works (3 items), Private by design, Works offline.
- ✓ Footer and "How we check".
- ◐ "Use it anywhere": one line each, with honest statuses:
  - Web is "Available now".
  - Android and iPhone are "Being tested on phones": the installable web app is built, but has not been checked on a real phone.
  - WhatsApp is "In development".

**Workspace:**
- ✓ Title and helper; tabs Text/Photo/PDF/Voice note.
- ✓ "Run on" options (Automatic / This device / Cloud) with one consequence line.
- ✓ Device status in plain words.
- ✓ "Make my checklist"; the empty notice shows "Add your notice first" and focuses the box.
- ✓ Cloud consent dialog, with "Don't ask again this session".
- ✓ Offline line plus "Read on this device".

**Results:**
- ✓ Summary format, "Read all aloud" (primary) and "Add dates to calendar".
  - The calendar adds only unambiguous dates that carry a year. Ambiguous, inferred or relative dates are skipped, never guessed.
- ✓ Step card: number, large action, chips (Deadline/Fee/Only if/Made on this device/Made in the cloud), status line ("Found in your notice" / "Check this step" / "Not in your notice"), "Show where it says this" (reveals and highlights), "I've done this".
- ✓ "What the notice doesn't say", "Also in your notice" (collapsed), Basic reading title and helper.
- ✓ Trust line once, plus "How we check".
- ✓ Removed from the default view: ms timings, "Firebase AI Logic", method names, issue codes, policy version and the ①②③ tier block. The guard `bannedWords` checks all 5 screens; 93 flagged strings became 1, the intended landing footer.

## Owner findings (29 Nov)

| # | Finding | Result |
|---|---|---|
| 1 | Input first; notice box within 3 Tabs of the skip link | ✓ Order: header → title → tabs and box → sample links → Run on → primary → results. e2e "skip link first; the notice box is reached within 3 Tab presses". |
| 2 | Remove the "Live AI / Stored sample" choice | ✓ Samples are now "Try a sample flyer" and "Try a sample notice". A sample result is labelled "Sample, not a live AI answer". |
| 3 | Method, consent checkbox and browser string moved | ✓ The method and browser are under Technical details. The consent checkbox is "Don't ask again this session" in the dialog. |
| 4 | Say it once | ✓ See law 4. |
| 5 | No nesting | ✓ |
| 6 | Black primary; no low-contrast disabled state | ✓ Always enabled. When empty it focuses the box. "Read without AI" is quiet. |
| 7 | "Where it runs" moves to the landing page | ✓ "Use it anywhere" uses simple rows on fixed columns. No empty cells, no "Not applicable". |
| 8 | Reading width | ✓ |
| 9 | Hero "How it works" | ✓ An aligned row on desktop, stacked on mobile. 2–3-word heading plus one line each. |

## Screen reader and keyboard (G)
- ✓ One h1 per page, landmarks and a skip link.
- ✓ Focus moves to "Your checklist" when the first steps arrive. The polite announcement is "Checklist ready: N steps, M to check", plus "Step n ready: …" for each step as it lands.
- ✓ Steps are an ordered list. Each heading starts with an off-screen "Step n of N," and is followed by its chips and status words.
- ✓ Dialogs trap focus, close on Escape and return focus. The title is focused first, so no action such as "Send" is pre-selected.
- ✓ Status is never shown by colour alone: icon plus word.
- ✓ axe: zero serious or critical issues in normal and high contrast, on 5 screens × 3 widths. The full e2e axe checks (all impacts) pass on landing, workspace and results.

## Self-review: what still looks generated rather than designed
1. **Too many underlined quiet buttons** in the workspace: Try a sample flyer, Try a sample notice, Read without AI, Get this device ready. They read as links. A grouped "More ways to start" would be calmer.
2. **The Technical details list** is a plain definition list. It is functional but not crafted.
3. **Verifier warning sentences** inside step cards are long (see law 13).
4. **The dialog overlay in full-page screenshots** only covers the first screen. Live, it covers the viewport; this is a screenshot artefact.
5. **On phones, step chips wrap one per line** when the step has a fee and an origin. That is acceptable, but a little tall.
