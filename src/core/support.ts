/**
 * Deterministic lexical checks that a cited quote plausibly SUPPORTS a step (finding F1),
 * that an "Applies if" condition comes from conditional language in the notice, and that
 * AI-raised follow-up questions are about completing a task.
 *
 * These checks are lexical. They catch a quote that exists but is about something else; they
 * cannot show that the AI understood the sentence. Thresholds are fixed constants measured on
 * the fixtures (see tests/unit/support.test.ts and docs/submission/evidence/05-on-device-eval.md).
 */
import { normalizeSimple } from "./text";

/** Minimum share of a step's key terms that must appear in its quote. Measured on fixtures: see tests. */
export const SUPPORT_THRESHOLD = 0.5;
/** Steps with fewer key terms than this are not judged (too little signal). */
export const SUPPORT_MIN_TERMS = 2;
/**
 * A condition must be (almost) entirely drawn from ONE conditional clause. Every correct condition in the
 * fixtures scores 1.0; a consequence restated as a condition ("who returns the wallet will be rewarded") scores 0.67.
 */
export const CONDITION_THRESHOLD = 0.75;

const STOP = new Set(
  (
    "a an the and or but nor so yet of to in on at by for from with without into onto upon about as is are was were be been being " +
    "am do does did done have has had having will would shall should can could may might must need needs it its this that these those " +
    "there here their them they you your yours we our us he she his her him i me my mine who whom whose which what when where why how " +
    "all any each every some no not none only also just than then very more most such own same other others either neither both " +
    "if unless please kindly hereby notice notify notified informed inform note noted student students candidate candidates " +
    "school university college faculty department dept requested request requests required require requires one"
  ).split(/\s+/),
);

// Common irregular forms seen in notices; regular forms are handled by suffix stripping.
const IRREGULAR: Record<string, string> = {
  found: "find", paid: "pay", brought: "bring", gave: "give", given: "give", sent: "send", made: "make",
  took: "take", taken: "take", went: "go", gone: "go", kept: "keep", left: "leave", lost: "lose",
  wrote: "write", written: "write", bought: "buy", met: "meet", held: "hold", told: "tell", sold: "sell",
  chosen: "choose", chose: "choose", begun: "begin", began: "begin", got: "get", gotten: "get",
};

export function stem(word: string): string {
  let w = word.toLowerCase();
  if (IRREGULAR[w]) return IRREGULAR[w];
  if (/^\d/.test(w)) return w.replace(/[,.]/g, "");
  if (w.length > 5 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  for (const suf of ["ations", "ation", "ments", "ment", "ings", "ing", "edly", "ed", "es", "s"]) {
    if (w.endsWith(suf) && w.length - suf.length >= 3) {
      w = w.slice(0, -suf.length);
      break;
    }
  }
  if (w.length > 3 && w.endsWith("e")) w = w.slice(0, -1);
  // doubled final consonant from -ing/-ed (e.g. "submitted" -> "submitt" -> "submit")
  if (w.length > 4 && /([bdgklmnprt])\1$/.test(w)) w = w.slice(0, -1);
  return w;
}

/** Key terms of a text: lower-cased, stop words removed, stemmed, de-duplicated. */
export function keyTerms(text: string): string[] {
  const words = normalizeSimple(text).replace(/-/g, " ").match(/[\p{L}][\p{L}']*|\d[\d,.]*/gu) ?? [];
  const out = new Set<string>();
  for (const raw of words) {
    const w = raw.replace(/'s$/, "").replace(/'/g, "");
    if (STOP.has(w)) continue;
    if (!/^\d/.test(w) && w.length < 3) continue;
    out.add(stem(w));
  }
  return [...out];
}

function termsMatch(a: string, b: string): boolean {
  if (a === b) return true;
  // shared stems of different derivations: register / registr(ation), examin(ation) / examin(er)
  const n = Math.min(a.length, b.length);
  if (n < 5) return false;
  let i = 0;
  while (i < n && a[i] === b[i]) i++;
  return i >= 5 && i >= 0.8 * n;
}

/** Share of `terms` that occur in `against` (0..1), or null when there are too few terms to judge. */
export function coverage(terms: string[], against: string[], minTerms = SUPPORT_MIN_TERMS): number | null {
  if (terms.length < minTerms) return null;
  const hit = terms.filter((t) => against.some((u) => termsMatch(t, u))).length;
  return hit / terms.length;
}

export interface SupportResult {
  /** Share of the step's key terms found in its quote, or null if not judged. */
  score: number | null;
  verdict: "matches" | "weak" | "not_judged";
  missing: string[];
}

export function quoteSupport(action: string, quote: string): SupportResult {
  const stepTerms = keyTerms(action);
  const quoteTerms = keyTerms(quote);
  const score = coverage(stepTerms, quoteTerms);
  const missing = stepTerms.filter((t) => !quoteTerms.some((u) => termsMatch(t, u)));
  if (score === null) return { score, verdict: "not_judged", missing };
  return { score, verdict: score >= SUPPORT_THRESHOLD ? "matches" : "weak", missing };
}

/* ------------------------------------------------------------------ */
/* Negation polarity                                                    */
/* ------------------------------------------------------------------ */

// Negating or excluding words. Deadline idioms ("no later than") are not negations of the action.
const NEGATION =
  /\b(?:not|no|never|without|except|unless|excluded|exclude|excluding|exempt|exempted|exemption|cannot|can't|don't|doesn't|mustn't|isn't|aren't|won't|shouldn't|needn't)\b/;
const NOT_A_NEGATION = /\b(?:no later than|not later than|no more than|not more than|no less than|not less than|without delay|no\.\s*\d)/g;

export function isNegated(text: string): boolean {
  return NEGATION.test(normalizeSimple(text).replace(NOT_A_NEGATION, " "));
}

/** True when exactly one of the step and its quote is negated ("pay" vs "do not pay", "exempt from paying"). */
export function negationMismatch(action: string, quote: string): boolean {
  return isNegated(action) !== isNegated(quote);
}

/* ------------------------------------------------------------------ */
/* Conditions ("Applies if")                                            */
/* ------------------------------------------------------------------ */

const COND_CUE =
  /\b(if|unless|only if|only for|only when|provided that|providing that|except|excluding|in case|in the event|whether|subject to|eligible|applies to|apply to|(?:students?|candidates?|those|anyone|persons?|applicants?) (?:who|with|on|from|in|whose)|(?:for|to) (?:all )?(?:students?|candidates?|those|applicants?|persons?))\b/g;
const CLAUSE_END = /[,;:]| (?:must|should|will|shall|are|is|can|may|would|need|needs|has to|have to)\b/;

/** Conditional clauses in the source: from each cue to the next comma or main verb. */
export function conditionalClauses(source: string): string[] {
  const norm = normalizeSimple(source);
  const out: string[] = [];
  for (const m of norm.matchAll(COND_CUE)) {
    const from = m.index! + m[0].length;
    const rest = norm.slice(from);
    const sentenceEnd = rest.search(/[.!?\n]/);
    const bounded = sentenceEnd >= 0 ? rest.slice(0, sentenceEnd) : rest;
    const stop = bounded.search(CLAUSE_END);
    out.push(m[0] + (stop >= 0 ? bounded.slice(0, stop) : bounded));
  }
  return out;
}

/* Restrictions: who or when a sentence applies to ------------------------------------------------- */

const PEOPLE = String.raw`students?|learners?|applicants?|candidates?|members?|residents?|staff|employees|pupils|parents|participants|those|anyone|persons?|people|customers|tenants|patients|users|beneficiaries|graduates|holders`;
const QUALIFIER = String.raw`who|whose|with|without|on|in|from|admitted|aged|over|under|above|below|older|younger|living|holding|registered|enrolled|eligible|already|that`;
/** A restrictive subject, e.g. "Students admitted on the State Merit Scholarship", "Learners over 60", "Those who…". */
const RESTRICT_SUBJECT = new RegExp(
  String.raw`\b(?:${PEOPLE})\s+(${QUALIFIER})\b[^,;:.!?]*?(?=\s(?:are|is|must|should|will|shall|can|may|need|needs|do|does|have|has|get|gets|receive|receives|pay|pays|qualify|qualifies)\b)`,
  "gi",
);
/** A restrictive clause: "if…", "unless…", "only if/for/when…", "except…", "provided that…". */
const RESTRICT_CLAUSE = /\b(only if|only for|only when|if|unless|except(?: for)?|provided that|providing that)\b[^,;:.!?]*/gi;

export interface Restriction {
  /** Exactly as written in the text. */
  raw: string;
  /** Key terms that carry the restriction (the words after the cue). */
  terms: string[];
}

/** Phrases in `text` that limit who or when it applies, copied verbatim. Deterministic. */
export function restrictions(text: string): Restriction[] {
  const out: Restriction[] = [];
  const add = (raw: string, cueIndex: number, cue: string) => {
    const r = raw.trim();
    if (!r || out.some((o) => o.raw === r)) return;
    const terms = keyTerms(raw.slice(cueIndex + cue.length));
    if (terms.length) out.push({ raw: r, terms });
  };
  for (const m of text.matchAll(RESTRICT_SUBJECT)) add(m[0], m[0].toLowerCase().indexOf(m[1].toLowerCase(), m[0].search(/\s/)), m[1]);
  for (const m of text.matchAll(RESTRICT_CLAUSE)) add(m[0], 0, m[1]);
  return out;
}

/** True when `stepText` keeps the restriction (most of its key terms). */
export function keepsRestriction(r: Restriction, stepText: string): boolean {
  return (coverage(r.terms, keyTerms(stepText), 1) ?? 0) >= CONDITION_THRESHOLD;
}

const EXEMPT = /\b(exempt|excused|waived|not required|need not|needn't|do not need|does not need|free of charge)\b/;
const NEGATIVE_STEP = /\b(do not|don't|does not|no need|not required|need not|never|skip)\b/;
/** An exemption sentence turned into a "do not…" step. */
export function exemptionAsBlanket(action: string, quote: string): boolean {
  return EXEMPT.test(normalizeSimple(quote)) && NEGATIVE_STEP.test(normalizeSimple(action));
}

/** True when the condition's key terms come from one conditional clause of the notice. */
export function conditionFromSource(condition: string, clauses: string[]): boolean {
  const terms = keyTerms(condition);
  if (terms.length === 0) return false;
  return clauses.some((c) => (coverage(terms, keyTerms(c), 1) ?? 0) >= CONDITION_THRESHOLD);
}

/* ------------------------------------------------------------------ */
/* Follow-up relevance                                                  */
/* ------------------------------------------------------------------ */

const COMPLETION_CUE =
  /\b(when (?:should|must|do|does|is|are|will|can)|by when|deadline|due date|closing|what date|which date|where|which (?:office|room|building|portal|account|bank|venue|address)|how (?:do|can|should|much|to|many)|fee|cost|amount|pay|payment|bank|document|form|bring|submit|upload|contact|e-?mail|phone|eligib|requir|who (?:should|must|can|do|to)|venue|location|open|close|regist)/;

/** A model-raised question is kept up front only if it is about completing one of the steps. */
export function isTaskRelevant(question: string, taskTexts: string[]): boolean {
  const q = normalizeSimple(question);
  if (!COMPLETION_CUE.test(q)) return false;
  const qTerms = keyTerms(question);
  return taskTexts.some((t) => (coverage(qTerms, keyTerms(t), 1) ?? 0) > 0);
}
