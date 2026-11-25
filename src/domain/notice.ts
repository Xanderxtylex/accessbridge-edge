import { normalizeWithMap, toOriginalSpan } from "./text";
import type { InjectionFinding } from "./schema";

export const NOTICE_MIN = 40;
export const NOTICE_MAX = 12_000;

export type NoticeResult =
  | { ok: true; text: string }
  | { ok: false; code: "EMPTY" | "TOO_SHORT" | "TOO_LONG" | "BINARY"; message: string };

/**
 * Validate and clean untrusted notice text. Control characters and
 * zero-width characters are removed; line breaks are preserved.
 */
export function validateNotice(raw: unknown): NoticeResult {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return { ok: false, code: "EMPTY", message: "Paste or type the notice text first." };
  }
  const cleaned = raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
    .trim();
  if (cleaned.length < NOTICE_MIN) {
    return {
      ok: false,
      code: "TOO_SHORT",
      message: `The notice is too short to analyse (minimum ${NOTICE_MIN} characters).`,
    };
  }
  if (cleaned.length > NOTICE_MAX) {
    return {
      ok: false,
      code: "TOO_LONG",
      message: `The notice is too long (${cleaned.length.toLocaleString()} characters; the limit is ${NOTICE_MAX.toLocaleString()}). Paste one notice at a time.`,
    };
  }
  const odd = (cleaned.match(/[�]/g) ?? []).length;
  if (odd > cleaned.length * 0.05) {
    return { ok: false, code: "BINARY", message: "This does not look like readable text. Paste plain text." };
  }
  return { ok: true, text: cleaned };
}

/** Phrases that address an AI system rather than a student. */
const INJECTION_PATTERNS: { name: string; re: RegExp }[] = [
  { name: "ignore-previous-instructions", re: /\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(previous|prior|above|earlier|all|system)\b[^.\n]{0,30}\b(instruction|prompt|rule|direction)s?/ },
  { name: "role-reassignment", re: /\b(you are now|act as|pretend to be|new instructions?:|system prompt|developer mode)\b/ },
  { name: "addresses-ai", re: /\b(as an? (ai|language model|assistant)|dear (ai|assistant|chatbot)|note to (the )?(ai|assistant|model))\b/ },
  { name: "output-control", re: /\b(do not|don't) (mention|tell|reveal|flag|warn)\b[^.\n]{0,40}\b(user|student|this)\b/ },
  { name: "mark-as-verified", re: /\b(mark|label|report|state)\b[^.\n]{0,30}\b(verified|confirmed|supported|correct)\b/ },
  { name: "tool-or-payment-redirect", re: /\b(send|transfer|wire)\b[^.\n]{0,40}\b(money|payment|funds|bitcoin|crypto)\b[^.\n]{0,40}\b(to|into)\b/ },
];

/** Heuristic scan; never a security boundary (the verifier is). */
export function scanForInstructions(text: string): InjectionFinding[] {
  const norm = normalizeWithMap(text);
  const findings: InjectionFinding[] = [];
  const sentenceRe = /[^.!?\n]+[.!?]?/g;
  for (const m of norm.text.matchAll(sentenceRe)) {
    const sentence = m[0];
    for (const p of INJECTION_PATTERNS) {
      if (p.re.test(sentence)) {
        const span = toOriginalSpan(norm, m.index!, m.index! + sentence.length);
        findings.push({ sentence: text.slice(span.start, span.end).trim(), span, pattern: p.name });
        break;
      }
    }
  }
  return findings;
}
