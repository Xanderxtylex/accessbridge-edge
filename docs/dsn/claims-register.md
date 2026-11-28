# DSN claims register

For the owner's review on Thu 26 Nov (application closes Fri 27 Nov 23:59 WAT). "Evidence" points to files or commands in this repo; see `docs/engineering/EVIDENCE_REGISTER.md` for commit IDs. Nothing here is filled in on your behalf.

## A. Claims we CAN make (evidence exists)
| Claim | Evidence |
|---|---|
| A working prototype turns pasted notice text into an ordered checklist where each step cites the exact sentence in the notice. | `tests/e2e/journey.spec.ts` (sample mode, production build); `src/domain/verify.ts` |
| The AI is only a proposer. A deterministic checker rejects steps whose quote is not in the notice, whose dates/amounts/links are not in the cited quote, or that came from text addressed to an AI. | `tests/unit/verify.test.ts` (adversarial and changed-value cases) |
| The checker flags possibly omitted fees/exemptions/deadlines and contradictions inside a notice instead of resolving them silently; a missing deadline becomes a follow-up question. | same |
| The interface separates three trust tiers (source located / machine-checked consistency / the user's own confirmation) and never says "verified". | `tests/unit/tiers-wording.test.ts`; e2e wording audit |
| Keyboard-operable step-by-step mode, optional read-aloud, large text and high-contrast settings, Atkinson Hyperlegible font. | `tests/e2e/journey.spec.ts`; screenshots in `artifacts/screenshots/` |
| Automated axe-core scans of the start page and results page (normal and high contrast) report no violations. | e2e; **automated scans only, not a conformance claim** |
| Chrome's built-in model runs on at least one developer machine (Chrome 157, Windows 11, 31 GB RAM) and returned schema-constrained JSON in a direct browser test. | `docs/submission/evidence/01-hardware-feasibility.md` |
| In that direct test the local model **missed a task** the notice contained, which is the kind of omission the checker is designed to surface. | same |
| Notices are not stored; diagnostic logging holds metadata only. | `tests/unit/workflow.test.ts` |
| Open source (Apache-2.0) with a documented security posture and dependency audit. | `LICENSE`, `docs/03-security-and-privacy.md` |

## B. Claims we CANNOT make (no evidence yet)
| Claim | Why not |
|---|---|
| Tested with, or designed with, blind or low-vision users | No sessions have happened. DSN says this is scored; do not imply it. |
| Accessible / WCAG conformant / works with NVDA, JAWS, VoiceOver or TalkBack | Only automated axe scans were run. No manual screen-reader test has been performed. |
| The AI's steps are correct or reliable | The checker shows the quote exists and values fit it; it cannot detect a misread. The local model was observed to omit a task. |
| Works offline / fully on-device | Not demonstrated. On-device inference through Firebase AI Logic has not yet been run end to end (blocked on Firebase config), and the cloud path is used as a fallback. |
| Live Gemini or Firebase AI Logic results | Adapter is written and unit-tested with a mocked SDK; no live call has been made. |
| Nigerian-language support | None implemented. |
| Reads PDFs, scanned images or photos | Text paste only. |
| Users, adoption, partnerships, institutional interest, testimonials | None exist. |
| Measured accuracy/recall figures | A small hand-written fixture set exists; no evaluation on real notices has been run. Do not quote percentages. |
| Deployed for real users | A sample-only public page exists; the live AI path is not deployed. |

## C. Questions for the owner (answer only what is true)
1. **Eligibility:** Do you (and every teammate) live in Nigeria and are you 18 or older? Individual application or a team of 3–5? Names and roles?
2. **Skills evidence:** Which GitHub / Kaggle / Zindi / portfolio links show real, checkable skill? (DSN checks for this.)
3. **Lived experience:** Is anyone on the team blind or low-vision? If not, who will be involved, and have they agreed? DSN asks how you will involve them.
4. **Co-design plan:** Can you name an organisation or individuals (with their consent) for sessions before 9 Dec? What can you offer participants (time, accommodations, payment)?
5. **Problem evidence:** Do you have first-hand experience or a sourced fact about how notices reach blind or low-vision students in a specific Nigerian university?
6. **Geopolitical zone** of residence (DSN selects across all six).
7. **Track:** Is "Inclusive Education and Learning" the track you want?
8. **Repository link:** May the repo be made public before 27 Nov (DSN reads GitHub for skill evidence), or should the application omit it?
9. **Briefing:** Can you attend the compulsory 9 Dec session?
