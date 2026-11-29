/**
 * "Ask about this notice": single-turn question answering, checked by code. Pure.
 * The model must answer from the notice and copy the sentence that supports the answer. Code then decides:
 *  - no answer or no quote            -> "The notice doesn't say."
 *  - quote not found in the notice    -> the answer is NOT shown ("doesn't say"), with a note that it couldn't be matched
 *  - a date/amount in the answer that is not in the quote -> shown as "Check this answer", with the reason
 *  - otherwise                        -> "Found in your notice", with the quote highlighted
 */
import { extractClaims, numericDateOrder, sameDate } from "./extract";
import { normalizeSimple } from "./text";
import { findQuote } from "./verify";

export { ASK_JSON_SCHEMA, QUESTION_MAX, buildAskPrompt } from "./ask-prompt";

export type AskVerdict =
  | { kind: "found"; answer: string; quote: string; span: { start: number; end: number } }
  | { kind: "check"; answer: string; quote: string; span: { start: number; end: number }; reason: string }
  | { kind: "not_said"; note?: string };

export function checkAnswer(notice: string, raw: string): AskVerdict {
  let v: { answer?: unknown; quote?: unknown };
  try {
    const s = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
    v = JSON.parse(s);
  } catch {
    return { kind: "not_said", note: "The answer couldn't be read, so it isn't shown." };
  }
  const answer = typeof v.answer === "string" ? v.answer.trim().slice(0, 600) : "";
  const quote = typeof v.quote === "string" ? v.quote.trim() : "";
  if (!answer || !quote) return { kind: "not_said" };
  const span = findQuote(notice, quote);
  if (!span) return { kind: "not_said", note: "An answer was suggested, but its source couldn't be found in your notice, so it isn't shown." };
  const quoteText = notice.slice(span.start, span.end);
  const order = numericDateOrder(normalizeSimple(notice)).order;
  const a = extractClaims(normalizeSimple(answer), order);
  const q = extractClaims(normalizeSimple(quoteText), order);
  const badDate = a.dates.find((d) => !q.dates.some((x) => sameDate(x, d)));
  const badAmount = a.amounts.find((m) => !q.amounts.some((x) => x.key === m.key));
  if (badDate || badAmount)
    return {
      kind: "check",
      answer,
      quote: quoteText,
      span,
      reason: `The answer mentions “${(badDate ?? badAmount)!.raw}”, which isn't in the sentence it points to. Check with whoever sent the notice.`,
    };
  return { kind: "found", answer, quote: quoteText, span };
}
