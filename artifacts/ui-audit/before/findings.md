# UI audit (before): the 10 worst problems for a non-technical user

Audited build: `fd7fd3a` (production `dpl_2HHiyAdKoPxoy975C9mnTKRB48Bn`). Run Sun 29 Nov 2026, 03:55 WAT, with `UI_AUDIT=before` (`tests/e2e/ui-audit.spec.ts`). Test doubles only: no real model, nothing sent to Google.

- **Coverage:** 13 states, all reachable, each captured at 1280 and 390 px, for **26 screenshots**.
- **Strings:** 1,066 visible string occurrences, 210 of them distinct, are in `strings.csv`. **93 occurrences are flagged as developer language**:

  | Flag | Occurrences |
  |---|---|
  | SDK or vendor names | 60 |
  | ids or codes | 19 |
  | "parts" or "chunks" | 12 |
  | raw milliseconds | 3 |

- **Page height at 390 px:** 5,273 px for the loading state, up to **10,307 px for a result**. That is 6 to 12 phone screens.

| # | Problem | Where | Why it hurts |
|---|---|---|---|
| 1 | **The result is 10,000+ px tall on a phone.** The checklist starts after five screens of settings, banners and explanations. | `results__*__390` | A screen-reader or magnifier user has to wade through everything to reach step 1. Within three seconds it is not clear what the screen is for. |
| 2 | **The same fact is said 3–5 times.** "Stays on this device", "nothing sent to Google" and "the cloud only if you agree" each appear in the hero, the option help, "What will happen", the origin card and the platform cards. A left-out sentence is listed twice, under "may have been left out" and "not turned into steps". | all states | Repetition buries the one line that matters and doubles listening time. |
| 3 | **Developer language in the default view:** "Firebase AI Logic", "Gemini Nano", "Chrome built-in model", "41 ms", "Code picked 4 sentence(s)", "106 of 367 characters", "Re-check 1 part", "On-device method: In parts". | results, workspace | The user cannot act on any of it, and it reads like a debug page. |
| 4 | **The three-tier block on every step** ("Source located / Machine check of values / Your confirmation", with ①②③). It repeats per step and explains internals. | step cards | Each step takes about a screen. The status could be one plain line. |
| 5 | **No single primary action.** The workspace shows 10+ buttons: Try flyer, Load sample, the tabs, Analyse, Basic mode, Re-check, Read aloud, Next/Previous, Show evidence, … | workspace, results | No obvious next step. The brief's law is one filled primary button. |
| 6 | **Settings before the task.** "Display", "How should this notice be analysed?", "Where should the AI run?", "On-device method", the consent checkbox and the device-status paragraph all come before the notice box. | `workspace__empty` | First-time users meet configuration before they can paste anything. |
| 7 | **The loading state is weak.** One small "Checked sentence n of N" line, no steps until everything finishes (minutes on device), and Cancel is easy to miss. | `workspace__loading` | With on-device runs taking minutes, the user waits with nothing to read. |
| 8 | **Errors and offline states are banners with long prose.** The fix is a separate button somewhere else on the page, for example "Basic mode (no AI)" at the bottom. | `workspace__error`, `workspace__offline` | The way forward is not next to the message. |
| 9 | **Visual hierarchy is made of boxes.** Bordered cards and coloured banners are nested everywhere. Headings are similar in size, and status colours are mixed with info colours. | all | Nothing stands out. The page looks generated, not designed. |
| 10 | **The landing pitch and the workspace are on one page.** The hero, "Where it runs" and the long disclaimer footer sit around the tool, and the installed PWA opens to the marketing text. | `workspace__*` | Installed-app users scroll past the pitch every time. |

## The five worst
- **#1 to #3 are the core:** a phone user cannot find the checklist, everything is said several times, and much of it is in developer language.
- **#4 and #5:** each step is too heavy, and there is no single next action.
