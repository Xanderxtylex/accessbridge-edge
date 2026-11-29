/**
 * Sentence mode for on-device extraction. Pure; no browser or Node globals.
 *
 *  1. CODE picks candidate sentences deterministically (requirement cues, or a date, amount, link or e-mail).
 *  2. The model answers ONE small question per sentence: is it a step, what is the action, is there a condition.
 *  3. CODE builds the proposed step. The quote is the candidate sentence itself, so the quote is always present in
 *     the notice. Dates, amounts, kind, mandatory and deadline come from the sentence, not from the model.
 *     The full verifier (verify.ts) still checks every step; nothing here assigns an evidence status.
 */
import type { Chunk } from "./chunk";
import { extractClaims, numericDateOrder } from "./extract";
import type { ProposedTask } from "./schema";
import { normalizeSimple, normalizeWithMap, toOriginalSpan } from "./text";
import { EXEMPT, MANDATORY, NEG_MANDATORY, splitSentences } from "./verify";
import { z } from "zod";
import { MAX_ACTIONS_PER_SENTENCE } from "./sentence-prompt";
export { DEFAULT_DEVICE_METHOD, type DeviceMethod, MAX_ACTIONS_PER_SENTENCE, SENTENCE_JSON_SCHEMA, buildSentencePrompt } from "./sentence-prompt";



/**
 * Requirement cues. The brief's list (must, should, required, submit, pay, apply, bring, register, attend, deadline
 * words) plus common instruction verbs and rule words found in notices (upload, complete, collect, visit, requested,
 * exempt, not allowed …). A sentence with a date, amount, link or e-mail is always a candidate.
 */
const CUES =
  /\b(must|should|shall|required|requires?|requested|compulsory|mandatory|need to|needs to|have to|has to|submit\w*|pay\w*|apply|applies|applying|application|bring|register\w*|registration|enrol\w*|attend\w*|complete|upload|collect\w*|visit|present|report|obtain|sign|fill|return|hand (?:it )?(?:in|back|over)|contact|email|exempt\w*|waive\w*|unless|except|not allowed|allowed|prohibited|forbidden|will lose|will not be|fees?|deadline|before|by|not later than|no later than|closes?|closing|last day|on or before|until|due|latest|opens?)\b/;

const MIN_SENTENCE_CHARS = 12; // the verifier rejects shorter quotes as too short to be evidence

export interface Candidate extends Chunk {
  /** Why code picked this sentence (for the omission list and the eval). */
  cues: string[];
}

const GREETING = /^(dear|hello|hi|greetings|good (morning|afternoon|evening))\b/;
const SIGN_OFF = /^(signed|sgd|yours|regards|kind regards|best regards|warm regards|sincerely|thank you|thanks|cheers|by order)\b/;
const META_LINE = /^(date|dated|ref|reference|ref\. no|our ref|your ref)\s*[:.]/;
/** "Anamika Iyer, HEAD GIRL", "Dr. J. Okafor, Registrar": a name and a title, nothing to do. */
const NAME_TITLE = /^(?:(?:dr|mr|mrs|ms|prof)\.?\s+)?[A-Z][\w.'-]*(?:\s+[A-Z][\w.'-]*){0,3},\s*[A-Za-z][A-Za-z .&'-]{1,40}$/;
/** Words that make a heading still worth checking ("REGISTRATION CLOSES FRIDAY"). */
const ACTION_CUE = /\b(must|should|required|pay|submit|apply|bring|register|attend|deadline|closes?|before|until|due|report|collect)\b/;

/**
 * Headers, titles, greetings, sign-offs and name lines are not steps. A heading is skipped only when it carries no
 * date, amount, link or e-mail and no action word, so "Deadline: 5 December" or "PAY ₦5,000 BY FRIDAY" are kept.
 */
export function isBoilerplate(text: string, norm: string, hasValue: boolean): boolean {
  if (GREETING.test(norm) || SIGN_OFF.test(norm) || META_LINE.test(norm)) return true;
  if (NAME_TITLE.test(text.trim()) && !ACTION_CUE.test(norm)) return true;
  if (hasValue || ACTION_CUE.test(norm)) return false;
  const words = text.trim().split(/\s+/);
  const noEndPunct = !/[.!?]$/.test(text.trim());
  const allCaps = /[A-Z]/.test(text) && !/[a-z]/.test(text);
  const capitalised = words.filter((w) => /^[A-Z0-9]/.test(w)).length / words.length;
  const minor = new Set(["and", "of", "the", "for", "to", "in", "on", "at", "a", "an", "&", "—", "-", "–"]);
  const titleCase = words.every((w) => /^[A-Z0-9]/.test(w) || minor.has(w.toLowerCase())) && capitalised >= 0.6;
  return noEndPunct && words.length <= 12 && (allCaps || titleCase);
}

export function candidateSentences(source: string): Candidate[] {
  const order = numericDateOrder(normalizeSimple(source)).order;
  const out: Candidate[] = [];
  for (const s of splitSentences(source)) {
    if (s.text.length < MIN_SENTENCE_CHARS) continue;
    const norm = normalizeSimple(s.text);
    const claims = extractClaims(norm, order);
    const hasValue = claims.dates.length + claims.amounts.length + claims.urls.length + claims.emails.length > 0;
    if (isBoilerplate(s.text, norm, hasValue)) continue;
    const cues: string[] = [];
    const cue = CUES.exec(norm);
    if (cue) cues.push(`cue: ${cue[1]}`);
    if (claims.dates.length) cues.push("date");
    if (claims.amounts.length) cues.push("amount");
    if (claims.urls.length) cues.push("link");
    if (claims.emails.length) cues.push("email");
    if (cues.length === 0) continue;
    out.push({ index: out.length, start: s.start, end: s.end, text: s.text, cues });
  }
  return out;
}

/** The notice's heading lines (before the first candidate), for context only. Bounded. */
export function noticeTitle(source: string, candidates: Candidate[]): string {
  const head = source.slice(0, candidates[0]?.start ?? Math.min(source.length, 200));
  const lines = head.split("\n").map((l) => l.trim()).filter(Boolean);
  return (lines.length ? lines.join(" — ") : source.split("\n")[0] ?? "").slice(0, 200);
}

/** What the model may return for one sentence. Untrusted. */


const SentenceActionSchema = z.object({
  action: z.string().trim().max(400).default(""),
  condition: z.string().trim().max(300).nullish(),
});
export const SentenceAnswerSchema = z.object({
  isStep: z.boolean(),
  actions: z.array(SentenceActionSchema).max(10).default([]),
});
export type SentenceAnswer = z.infer<typeof SentenceAnswerSchema>;





const BatchAnswerSchema = z.object({ results: z.array(SentenceAnswerSchema.extend({ n: z.number().int() })).max(20) });

/** Parse a batch answer into one answer per sentence (by n). Missing entries become null (sentence failed). */
export function parseBatchAnswer(raw: string, count: number): { ok: true; answers: (SentenceAnswer | null)[] } | { ok: false; message: string } {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end < start) return { ok: false, message: "The AI answer for these sentences had no structured data." };
  let value: unknown;
  try {
    value = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return { ok: false, message: "The AI answer for these sentences was not valid structured data." };
  }
  const parsed = BatchAnswerSchema.safeParse(value);
  if (!parsed.success) return { ok: false, message: "The AI answer for these sentences did not match the required format." };
  const answers: (SentenceAnswer | null)[] = Array.from({ length: count }, () => null);
  for (const r of parsed.data.results) if (r.n >= 1 && r.n <= count && !answers[r.n - 1]) answers[r.n - 1] = { isStep: r.isStep, actions: r.actions };
  return { ok: true, answers };
}

export type SentenceParse = { ok: true; answer: SentenceAnswer } | { ok: false; code: "NO_JSON" | "INVALID_JSON" | "SCHEMA_MISMATCH"; message: string };

export function parseSentenceAnswer(raw: string): SentenceParse {
  let body = raw.trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)\s*(?:```)?$/i.exec(body);
  if (fence) body = fence[1].trim();
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end < start) return { ok: false, code: "NO_JSON", message: "The AI answer for this sentence had no structured data." };
  let value: unknown;
  try {
    value = JSON.parse(body.slice(start, end + 1));
  } catch {
    return { ok: false, code: "INVALID_JSON", message: "The AI answer for this sentence was not valid structured data." };
  }
  const parsed = SentenceAnswerSchema.safeParse(value);
  if (!parsed.success) return { ok: false, code: "SCHEMA_MISMATCH", message: "The AI answer for this sentence did not match the required format." };
  return { ok: true, answer: parsed.data };
}

const FEEISH = /\b(fee|fees|pay|payment|tuition|levy|charge|charges|dues)\b/;
const DEADLINE_CUE = /\b(deadline|before|by|not later than|no later than|closes?|closing|last day|on or before|until|due|latest)\b/;

/**
 * Code-built steps for a sentence the model called a step: one per usable action (at most MAX_ACTIONS_PER_SENTENCE),
 * each citing the same sentence as its quote. kind / mandatory / deadline / dates / amounts are derived by code.
 * Values: with one action, every date and amount in the sentence. With several, each action gets the values its own
 * wording mentions; a value no action mentions goes to every action, so no value is ever dropped.
 */
export function tasksFromSentence(c: Candidate, answer: SentenceAnswer): ProposedTask[] {
  if (!answer.isStep) return [];
  const actions = answer.actions.filter((a) => a.action.length >= 3).slice(0, MAX_ACTIONS_PER_SENTENCE);
  if (actions.length === 0) return [];
  const nm = normalizeWithMap(c.text);
  const claims = extractClaims(nm.text);
  const original = (x: { start: number; end: number }) => {
    const sp = toOriginalSpan(nm, x.start, x.end);
    return c.text.slice(sp.start, sp.end).slice(0, 80);
  };
  const negMand = NEG_MANDATORY.test(nm.text);
  const values = [...claims.dates.map((d) => ({ kind: "date" as const, key: d.key, text: original(d) })), ...claims.amounts.map((a) => ({ kind: "amount" as const, key: a.key, text: original(a) }))];
  const mentions = actions.map((a) => {
    const ac = extractClaims(normalizeSimple(a.action));
    const keys = new Set([...ac.dates.map((d) => d.key), ...ac.amounts.map((x) => x.key)]);
    return new Set(values.filter((v) => keys.has(v.key)).map((v) => v.key));
  });
  const unclaimed = values.filter((v) => !mentions.some((m) => m.has(v.key)));
  return actions.map((a, i) => {
    const mine = actions.length === 1 ? values : [...values.filter((v) => mentions[i].has(v.key)), ...unclaimed];
    const dates = mine.filter((v) => v.kind === "date");
    const amounts = mine.filter((v) => v.kind === "amount");
    const condition = a.condition && a.condition.length > 0 ? a.condition : null;
    const kind: ProposedTask["kind"] =
      amounts.length > 0 || FEEISH.test(nm.text)
        ? "payment"
        : EXEMPT.test(nm.text) || negMand
          ? "exemption"
          : condition
            ? "condition"
            : dates.length > 0 && DEADLINE_CUE.test(nm.text)
              ? "deadline"
              : "action";
    return {
      id: `s${i + 1}`,
      order: i + 1,
      action: a.action,
      kind,
      mandatory: MANDATORY.test(nm.text) && !negMand,
      deadline: dates.length > 0 ? "stated" : "not_applicable",
      dates: dates.slice(0, 6).map((v) => ({ text: v.text })),
      amounts: amounts.slice(0, 6).map((v) => ({ text: v.text })),
      condition,
      quote: c.text.slice(0, 800),
      explanation: "",
    };
  });
}
