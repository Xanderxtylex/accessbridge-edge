/**
 * BASIC MODE: key facts found by deterministic code, with no AI. Every fact is tied to the exact sentence it
 * comes from, with offsets into the ORIGINAL text. No steps are invented. Pure; no browser or Node globals.
 */
import { type NumericOrder, extractClaims, formatDateKey, numericDateOrder } from "./extract";
import { findNoticeDate, findRelativeDates } from "./relative";
import { normalizeWithMap, toOriginalSpan } from "./text";
import { splitSentences } from "./verify";

export type FactKind = "date" | "relative_date" | "amount" | "deadline_cue" | "link" | "email" | "requirement_cue";

export interface Fact {
  kind: FactKind;
  /** Exactly as written in the source. */
  text: string;
  /** Plain-language reading, e.g. "3 December 2026", or a note that the date is ambiguous. */
  reading: string | null;
  needsReview: boolean;
  span: { start: number; end: number };
  sentence: { text: string; start: number; end: number };
}

const DEADLINE_CUE = /\b(deadline|closing date|closes?|no later than|not later than|on or before|before|by|until|due|last day|expires?|latest)\b/g;
const REQUIREMENT_CUE = /\b(must|required|requires?|compulsory|mandatory|shall|need to|have to)\b/g;

export interface FactSheet {
  facts: Fact[];
  /** How numeric dates were read, and why (null when the notice does not settle it). */
  dateFormat: { order: NumericOrder; reason: string | null };
  sentences: number;
}

export function extractFacts(source: string): FactSheet {
  const fmt = numericDateOrder(normalizeWithMap(source).text);
  const facts: Fact[] = [];
  const sentences = splitSentences(source);
  const noticeDate = findNoticeDate(source);
  for (const s of sentences) {
    // Relative dates ("this Sunday", "within 48 hours of allocation"): same wording as the checklist verifier.
    for (const r of findRelativeDates(s.text, noticeDate, s.start))
      facts.push({ kind: "relative_date", text: source.slice(r.span.start, r.span.end), reading: r.message, needsReview: true, span: r.span, sentence: { text: s.text, start: s.start, end: s.end } });
    const nm = normalizeWithMap(s.text);
    const at = (c: { start: number; end: number }) => {
      const sp = toOriginalSpan(nm, c.start, c.end);
      return { start: s.start + sp.start, end: s.start + sp.end };
    };
    const push = (kind: FactKind, c: { start: number; end: number }, reading: string | null, needsReview = false) => {
      const span = at(c);
      facts.push({ kind, text: source.slice(span.start, span.end), reading, needsReview, span, sentence: { text: s.text, start: s.start, end: s.end } });
    };
    const claims = extractClaims(nm.text, fmt.order);
    for (const d of claims.dates) {
      if (d.ambiguous && d.alt) push("date", d, `This date could mean ${formatDateKey(d.key)} or ${formatDateKey(d.alt)} — confirm with the issuer.`, true);
      else push("date", d, d.inferred && fmt.reason ? `${formatDateKey(d.key)} (read this way because ${fmt.reason})` : formatDateKey(d.key));
    }
    for (const a of claims.amounts) push("amount", a, null);
    for (const u of claims.urls) push("link", u, null);
    for (const e of claims.emails) push("email", e, null);
    for (const m of nm.text.matchAll(DEADLINE_CUE)) if (claims.dates.length > 0) push("deadline_cue", { start: m.index!, end: m.index! + m[0].length }, null);
    for (const m of nm.text.matchAll(REQUIREMENT_CUE)) push("requirement_cue", { start: m.index!, end: m.index! + m[0].length }, null);
  }
  facts.sort((a, b) => a.span.start - b.span.start || a.kind.localeCompare(b.kind));
  return { facts, dateFormat: fmt, sentences: sentences.length };
}

/** Plain text for reading aloud: one line per sentence that carries facts, in notice order. */
export function factsToSpeech(sheet: FactSheet): string[] {
  const bySentence = new Map<number, Fact[]>();
  for (const f of sheet.facts) {
    if (f.kind === "deadline_cue" || f.kind === "requirement_cue") continue;
    const list = bySentence.get(f.sentence.start) ?? [];
    list.push(f);
    bySentence.set(f.sentence.start, list);
  }
  return [...bySentence.values()].map((fs) => {
    const parts = fs.map((f) => (f.kind === "date" ? `date: ${f.reading}` : f.kind === "relative_date" ? `relative date “${f.text}”: ${f.reading}` : `${f.kind}: ${f.text}`));
    return `${fs[0].sentence.text} — ${parts.join("; ")}.`;
  });
}
