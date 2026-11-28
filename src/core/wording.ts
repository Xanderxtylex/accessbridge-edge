/**
 * Wording policy for user-facing text (UI, aria-labels, domain messages).
 * A quote found in the notice proves the text is PRESENT. It does not prove
 * the AI's reading is right, so nothing may say "verified" or imply certainty.
 * Used by the unit wording audit and the browser wording audit.
 */
export const FORBIDDEN_WORDING: { re: RegExp; why: string }[] = [
  { re: /\bverif(?:y|ies|ied|ication|ying)\b/i, why: "implies verified truth; say 'source located' or 'consistent with the quote'" },
  { re: /\bproof\b|\bproven\b|\bproves?\b/i, why: "implies proof" },
  { re: /\bguarantee[sd]?\b/i, why: "implies a guarantee" },
  { re: /\baccurate(?:ly)?\b/i, why: "implies accuracy that is not established" },
  { re: /\bcertified\b/i, why: "implies certification" },
  { re: /\btrusted\b|\bsafe to rely\b|\ball good\b/i, why: "implies safety" },
  { re: /\bcorrect(?:ly)?\b/i, why: "implies the AI or the notice is correct" },
  { re: /\bmatched your notice\b/i, why: "overstates what a quote match shows" },
  { re: /(?<!not )\bconfirmed\b(?! by you)/i, why: "'confirmed' is reserved for the user's own confirmation" },
];

export function findForbiddenWording(text: string): { phrase: string; why: string }[] {
  const hits: { phrase: string; why: string }[] = [];
  for (const { re, why } of FORBIDDEN_WORDING) {
    const m = re.exec(text);
    if (m) hits.push({ phrase: m[0], why });
  }
  return hits;
}

/** Plain-language labels for the three separate trust tiers. */
export const TIER_TEXT = {
  sourceLocated: {
    yes: "Yes. The quote is in your notice. This shows the text is there, not that the step is right.",
    no: "No. The quote was not found in your notice.",
  },
  quoteSupport: {
    matches: "Most key words of the step appear in the quote.",
    weak: "Quote may not support this step: few of its key words appear in the quote. Read the sentence yourself.",
    not_judged: "The step is too short to compare with the quote.",
    not_checked: "Not compared, because the quote was not found.",
  },
  consistency: {
    consistent: "The dates, amounts and links in this step are consistent with the quote.",
    inconsistent: "The dates, amounts or links in this step do not all fit the quote. See the warnings.",
    nothing_to_check: "This step states no date, amount or link, so there was nothing to check.",
    not_checked: "Not checked, because the quote was not found.",
  },
  user: { no: "Not confirmed yet. Only you can confirm a step.", yes: "Confirmed by you." },
} as const;
