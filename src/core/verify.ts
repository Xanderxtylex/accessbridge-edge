import {
  type ClaimSet,
  dateKeysMatch,
  extractClaims,
  extractDates,
  formatDateKey,
  type NumericOrder,
  numericDateOrder,
  sameDate,
  extractAmounts,
  hasDateKey,
} from "./extract";
import { scanForInstructions } from "./notice";
import {
  type Conflict,
  type ConsistencyTier,
  type EvidenceStatus,
  type FollowUp,
  type Issue,
  type IssueCode,
  type Omission,
  type PlanStatus,
  POLICY_VERSION,
  type Proposal,
  type ProposedTask,
  type VerifiedPlan,
  type VerifiedTask,
} from "./schema";
import { conditionFromSource, conditionalClauses, exemptionAsBlanket, isNegated, isTaskRelevant, keepsRestriction, negationMismatch, quoteSupport, restrictions } from "./support";
import { normalizeSimple, normalizeWithMap, toOriginalSpan } from "./text";
import { type RelativeFinding, findNoticeDate, findRelativeDates } from "./relative";

/* ------------------------------------------------------------------ */
/* Sentence analysis of the SOURCE notice (independent of the model)    */
/* ------------------------------------------------------------------ */

export const MANDATORY = /\b(must|required|requires?|compulsory|mandatory|shall|obligatory|need to|have to|is a must)\b/;
export const NEG_MANDATORY =/\b(not|no longer|never|isn't|is not)\b[^.\n]{0,20}\b(required|compulsory|mandatory|necessary|must)\b/;
const OPTIONAL = /\b(optional|may choose|if you wish|if you want|voluntary|at your discretion)\b/;
export const EXEMPT =/\b(exempt|exempted|exemption|exemptions|except|unless|waived|waiver|does not apply|do not apply|not applicable to|excluded)\b/;
const FEE_WORDS = /\b(fee|fees|pay|payment|tuition|levy|charge|charges|dues)\b/;
const DEADLINE_CUE = /\b(deadline|before|by|not later than|no later than|closes?|closing|last day|on or before|until|due|latest)\b/;
const LATE_CUE = /\b(late|extended|extension|after|penalty|reopen|reopens|reopened)\b/;

const TOPICS: { topic: Conflict["topic"]; re: RegExp }[] = [
  { topic: "registration", re: /\b(regist|enrol|enroll)/ },
  { topic: "payment", re: /\b(fee|fees|pay|payment|tuition|levy|dues)\b/ },
  { topic: "submission", re: /\b(submit|submission|upload|hand in|return)/ },
  { topic: "clearance", re: /\b(clear|clearance)/ },
];

const NO_SPLIT_BEFORE = /\b(dr|mr|mrs|ms|prof|no|st|vs|etc|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\.$/i;

interface Sentence {
  start: number;
  end: number;
  text: string;
  norm: string;
  /** Text of a claim exactly as written in the notice (not lower-cased). */
  original: (c: { start: number; end: number }) => string;
  claims: ClaimSet;
  mandatory: boolean;
  exempt: boolean;
  feeLike: boolean;
  deadlineLike: boolean;
}

export function splitSentences(source: string): { start: number; end: number; text: string }[] {
  const out: { start: number; end: number; text: string }[] = [];
  let start = 0;
  const push = (s: number, e: number) => {
    const raw = source.slice(s, e);
    const trimmedStart = s + (raw.length - raw.trimStart().length);
    const trimmedEnd = e - (raw.length - raw.trimEnd().length);
    if (trimmedEnd > trimmedStart) out.push({ start: trimmedStart, end: trimmedEnd, text: source.slice(trimmedStart, trimmedEnd) });
  };
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === "\n") {
      push(start, i);
      start = i + 1;
    } else if ((ch === "." || ch === "!" || ch === "?") && /\s/.test(source[i + 1] ?? " ")) {
      // do not split inside decimals or after common abbreviations
      const before = source.slice(Math.max(0, i - 6), i + 1);
      if (ch === "." && NO_SPLIT_BEFORE.test(before)) continue;
      push(start, i + 1);
      start = i + 1;
    }
  }
  push(start, source.length);
  return out;
}

function analyseSentences(source: string, order: NumericOrder): Sentence[] {
  return splitSentences(source).map((s) => {
    const nm = normalizeWithMap(s.text);
    const norm = nm.text;
    const claims = extractClaims(norm, order);
    const negMand = NEG_MANDATORY.test(norm);
    return {
      ...s,
      norm,
      original: (c: { start: number; end: number }) => {
        const sp = toOriginalSpan(nm, c.start, c.end);
        return s.text.slice(sp.start, sp.end);
      },
      claims,
      mandatory: MANDATORY.test(norm) && !negMand,
      exempt: EXEMPT.test(norm) || negMand,
      feeLike: claims.amounts.length > 0 || FEE_WORDS.test(norm),
      deadlineLike: claims.dates.length > 0 && DEADLINE_CUE.test(norm),
    };
  });
}

/* ------------------------------------------------------------------ */
/* Conflicts and omissions                                              */
/* ------------------------------------------------------------------ */


function findConflicts(sentences: Sentence[]): Conflict[] {
  const conflicts: Conflict[] = [];

  // Dates: differing dates for the same topic's deadline.
  for (const { topic } of TOPICS) {
    // a sentence belongs to the FIRST topic it matches (priority order)
    const owned = sentences.filter(
      (s) => s.deadlineLike && !LATE_CUE.test(s.norm) && TOPICS.find((t) => t.re.test(s.norm))?.topic === topic,
    );
    const distinct: { key: string; raw: string }[] = [];
    const spans: { start: number; end: number }[] = [];
    for (const s of owned) {
      for (const d of s.claims.dates) {
        if (!distinct.some((x) => dateKeysMatch(x.key, d.key))) distinct.push({ key: d.key, raw: s.original(d) });
      }
      spans.push({ start: s.start, end: s.end });
    }
    if (distinct.length > 1) {
      conflicts.push({
        topic,
        kind: "date",
        values: distinct.map((d) => d.raw),
        spans,
        message: `The notice gives different ${topic} dates: ${distinct.map((d) => d.raw).join(" and ")}. Ask the issuing office which date applies before relying on either.`,
      });
    }
  }

  // Amounts: differing amounts for the same labelled fee.
  const groups = new Map<string, { key: string; raw: string; span: { start: number; end: number } }[]>();
  for (const s of sentences) {
    if (s.claims.amounts.length === 0 || !FEE_WORDS.test(s.norm)) continue;
    if (/\b(late|penalty|additional|extra|instal|deposit|refund|scholarship|discount|per |each|optional)\b/.test(s.norm)) continue;
    const label = /\b([a-z]+)\s+(fee|fees|levy|charge)\b/.exec(s.norm);
    const skip = new Set(["the", "a", "this", "your", "of", "no", "any", "total", "following", "that", "all", "each", "and", "or", "to", "for"]);
    const name = label && !skip.has(label[1]) ? `${label[1]} fee` : "fee";
    const list = groups.get(name) ?? [];
    for (const a of s.claims.amounts) list.push({ key: a.key, raw: s.original(a), span: { start: s.start, end: s.end } });
    groups.set(name, list);
  }
  for (const [name, list] of groups) {
    const keys = [...new Set(list.map((l) => l.key))];
    if (keys.length > 1) {
      const raws = keys.map((k) => list.find((l) => l.key === k)!.raw);
      conflicts.push({
        topic: "payment",
        kind: "amount",
        values: raws,
        spans: list.map((l) => l.span),
        message: `The notice gives different amounts for the ${name}: ${raws.join(" and ")}. Ask the issuing office which amount applies before paying.`,
      });
    }
  }
  return conflicts;
}

function overlapLen(a: { start: number; end: number }, b: { start: number; end: number }) {
  return Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
}

function findOmissions(sentences: Sentence[], covering: { start: number; end: number }[]): Omission[] {
  const out: Omission[] = [];
  for (const s of sentences) {
    const kind: Omission["kind"] | null =
      s.claims.amounts.length > 0
        ? "fee"
        : s.exempt
          ? "exemption"
          : s.deadlineLike
            ? "deadline"
            : s.mandatory
              ? "mandatory"
              : null;
    if (!kind) continue;
    const len = s.end - s.start;
    const need = Math.min(len * 0.4, 40);
    const covered = covering.some((c) => overlapLen(c, s) >= need);
    if (covered) continue;
    const label = { fee: "an amount or fee", exemption: "an exemption or condition", deadline: "a deadline", mandatory: "a mandatory requirement" }[kind];
    out.push({
      kind,
      sentence: s.text,
      span: { start: s.start, end: s.end },
      message: `The checklist does not cover this sentence, which mentions ${label}. It may have been left out.`,
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Per-task verification                                                */
/* ------------------------------------------------------------------ */

function locateQuote(
  source: ReturnType<typeof normalizeWithMap>,
  quote: string,
): { span: { start: number; end: number } } | { error: IssueCode } {
  const nq = normalizeSimple(quote)
    .replace(/^[\s"'“”.…-]+|[\s"'“”.…-]+$/g, "");
  const segments = nq.split(/\s*(?:\.{3}|…)\s*/).filter((s) => s.length > 0);
  if (nq.length < 12 || segments.some((s) => s.length < 6)) return { error: "QUOTE_TOO_SHORT" };
  let pos = 0;
  let first = -1;
  let lastEnd = 0;
  for (const seg of segments) {
    const idx = source.text.indexOf(seg, pos);
    if (idx < 0) return { error: "QUOTE_NOT_FOUND" };
    if (first < 0) first = idx;
    pos = idx + seg.length;
    lastEnd = pos;
  }
  return { span: toOriginalSpan(source, first, lastEnd) };
}

function pushIssue(list: Issue[], code: IssueCode, severity: Issue["severity"], message: string) {
  if (!list.some((i) => i.code === code && i.message === message)) list.push({ code, severity, message });
}

function verifyTask(
  task: ProposedTask,
  id: string,
  source: string,
  srcNorm: ReturnType<typeof normalizeWithMap>,
  srcClaims: ClaimSet,
  clauses: string[],
  fmt: { order: NumericOrder; reason: string | null },
  relatives: RelativeFinding[] = [],
): { task: VerifiedTask; followUp: FollowUp | null } {
  const issues: Issue[] = [];
  let span: { start: number; end: number } | null = null;
  let support: VerifiedTask["tiers"]["quoteSupport"] = "not_checked";
  let condition = task.condition ?? null;
  /** Amount text exactly as the notice writes it (currency symbol included), keyed by the step's own text. */
  const amountAsWritten = new Map<string, string>();
  let followUp: FollowUp | null = null;
  let valuesChecked = 0;

  const located = locateQuote(srcNorm, task.quote);
  if ("error" in located) {
    pushIssue(
      issues,
      located.error,
      "error",
      located.error === "QUOTE_TOO_SHORT"
        ? "The supporting quote is too short to be meaningful evidence."
        : "The supporting quote was not found in your notice, so this step could not be matched to it.",
    );
  } else {
    span = located.span;
    const quoteText = source.slice(span.start, span.end);
    const quoteNorm = normalizeWithMap(quoteText);
    const quoteClaims = extractClaims(quoteNorm.text, fmt.order);
    const asWritten = (c: { start: number; end: number }) => {
      const sp = toOriginalSpan(quoteNorm, c.start, c.end);
      return quoteText.slice(sp.start, sp.end);
    };

    // F1: the quote must be ABOUT this step, not merely present in the notice.
    const sup = quoteSupport(task.action, quoteText);
    support = sup.verdict;
    if (sup.verdict === "weak")
      pushIssue(
        issues,
        "QUOTE_MAY_NOT_SUPPORT",
        "warning",
        `Quote may not support this step: the cited sentence does not mention ${sup.missing.length === 1 ? "a key word" : "most key words"} of the step. Read the sentence yourself before relying on this step.`,
      );
    // Negation: "pay" vs "do not pay" / "exempt from paying" (either direction) needs the reader's judgement.
    if (negationMismatch(task.action, quoteText)) {
      support = "weak";
      pushIssue(
        issues,
        "NEGATION_MISMATCH",
        "warning",
        isNegated(quoteText)
          ? "Quote may not support this step: the cited sentence contains a negation or exception (such as “not”, “except” or “exempt”) that the step leaves out. Check whether this step applies to you."
          : "Quote may not support this step: the step says not to do something, but the cited sentence has no such negation. Check the sentence yourself.",
      );
    }

    // Declared dates
    for (const d of task.dates) {
      const keys = extractDates(normalizeSimple(d.text), fmt.order);
      if (keys.length === 0) {
        pushIssue(issues, "DATE_UNPARSEABLE", "warning", `The date “${d.text}” could not be machine-checked against the notice.`);
        continue;
      }
      for (const k of keys) {
        const inQuote = quoteClaims.dates.find((c) => sameDate(c, k));
        const inSource = srcClaims.dates.find((c) => sameDate(c, k));
        if (inQuote) {
          if (inQuote.key.startsWith("????") && !k.key.startsWith("????"))
            pushIssue(issues, "DATE_AMBIGUOUS", "warning", `The notice gives “${inQuote.raw}” without a year; the step adds a year the notice does not state.`);
        } else if (inSource) {
          pushIssue(issues, "DATE_NOT_IN_QUOTE", "warning", `The date “${d.text}” appears in the notice, but not in the sentence cited for this step.`);
        } else {
          pushIssue(issues, "DATE_NOT_IN_NOTICE", "error", `The date “${d.text}” does not appear anywhere in your notice.`);
        }
      }
    }

    // Numeric dates in the cited sentence: never pick a reading silently.
    for (const c of quoteClaims.dates) {
      const written = asWritten(c);
      if (c.ambiguous && c.alt)
        pushIssue(
          issues,
          "DATE_AMBIGUOUS",
          "warning",
          `This date could mean ${formatDateKey(c.key)} or ${formatDateKey(c.alt)} — confirm with the issuer. (The notice writes “${written}”.)`,
        );
      else if (c.inferred && fmt.reason)
        pushIssue(issues, "DATE_FORMAT_INFERRED", "info", `“${written}” is read as ${formatDateKey(c.key)}, because ${fmt.reason}.`);
    }

    // Declared amounts
    for (const a of task.amounts) {
      const keys = extractAmounts(normalizeSimple(a.text));
      if (keys.length === 0) {
        pushIssue(issues, "AMOUNT_UNPARSEABLE", "warning", `The amount “${a.text}” could not be machine-checked against the notice.`);
        continue;
      }
      for (const k of keys) {
        const hit = quoteClaims.amounts.find((c) => c.key === k.key);
        if (hit) {
          if (keys.length === 1) amountAsWritten.set(a.text, asWritten(hit));
          continue;
        }
        if (srcClaims.amounts.some((c) => c.key === k.key))
          pushIssue(issues, "AMOUNT_NOT_IN_QUOTE", "warning", `The amount “${a.text}” appears in the notice, but not in the sentence cited for this step.`);
        else pushIssue(issues, "AMOUNT_NOT_IN_NOTICE", "error", `The amount “${a.text}” does not appear anywhere in your notice.`);
      }
    }

    // Prose the model wrote must not introduce values the notice does not contain.
    const prose = normalizeSimple([task.action, task.explanation, task.condition ?? ""].join(" . "));
    const proseClaims = extractClaims(prose, fmt.order);
    valuesChecked =
      new Set([...task.dates.map((d) => d.text), ...task.amounts.map((a) => a.text), ...[...proseClaims.dates, ...proseClaims.amounts, ...proseClaims.urls, ...proseClaims.emails].map((c) => c.raw)]).size;
    for (const d of proseClaims.dates) {
      if (!hasDateKey(srcClaims.dates, d))
        pushIssue(issues, "PROSE_VALUE_NOT_IN_NOTICE", "error", `The step text mentions the date “${d.raw}”, which is not in your notice.`);
      else if (!hasDateKey(quoteClaims.dates, d))
        pushIssue(issues, "PROSE_VALUE_NOT_IN_QUOTE", "warning", `The step text mentions the date “${d.raw}”, which is not in the cited sentence.`);
    }
    for (const a of proseClaims.amounts) {
      if (!srcClaims.amounts.some((c) => c.key === a.key))
        pushIssue(issues, "PROSE_VALUE_NOT_IN_NOTICE", "error", `The step text mentions the amount “${a.raw}”, which is not in your notice.`);
      else if (!quoteClaims.amounts.some((c) => c.key === a.key))
        pushIssue(issues, "PROSE_VALUE_NOT_IN_QUOTE", "warning", `The step text mentions the amount “${a.raw}”, which is not in the cited sentence.`);
    }
    for (const u of proseClaims.urls) {
      if (!srcClaims.urls.some((c) => c.key === u.key))
        pushIssue(issues, "LINK_NOT_IN_NOTICE", "error", `The step text contains the link “${u.raw}”, which is not in your notice.`);
    }
    for (const e of proseClaims.emails) {
      if (!srcClaims.emails.some((c) => c.key === e.key))
        pushIssue(issues, "LINK_NOT_IN_NOTICE", "error", `The step text contains the e-mail address “${e.raw}”, which is not in your notice.`);
    }

    // Deadline claim consistency
    if (task.deadline === "stated" && task.dates.length === 0)
      pushIssue(issues, "DEADLINE_CLAIM_MISMATCH", "warning", "The step says a date is stated but lists none.");
    if (task.deadline === "not_stated") {
      if (quoteClaims.dates.length > 0)
        pushIssue(issues, "DEADLINE_CLAIM_MISMATCH", "warning", `The step says no date is stated, but the cited sentence contains “${quoteClaims.dates[0].raw}”.`);
      else
        followUp = {
          source: "verifier",
          question: `The notice does not state a date for “${task.action}”. Ask the issuing office for the date before planning around it.`,
        };
    }

    // Mandatory wording
    const q = normalizeSimple(quoteText);
    const quoteSaysMandatory = MANDATORY.test(q) && !NEG_MANDATORY.test(q);
    const quoteSaysOptional = OPTIONAL.test(q) || NEG_MANDATORY.test(q);
    if (task.mandatory && quoteSaysOptional && !quoteSaysMandatory)
      pushIssue(issues, "MANDATORY_MISMATCH", "warning", "The step is marked mandatory, but the cited sentence uses optional or “not required” wording.");
    if (!task.mandatory && quoteSaysMandatory)
      pushIssue(issues, "MANDATORY_MISMATCH", "warning", "The step is marked optional, but the cited sentence uses mandatory wording.");
  }

  // An "Applies if" condition must come from conditional language in the notice; otherwise it is not shown.
  if (condition && !conditionFromSource(condition, clauses)) {
    pushIssue(
      issues,
      "CONDITION_DROPPED",
      "warning",
      `The AI gave a condition for this step (“${condition.slice(0, 160)}”), but the notice does not state it as a condition, so it is not shown.`,
    );
    condition = null;
  }

  // Dropped condition: the cited sentence limits who or when it applies ("Students admitted on…", "Learners over 60",
  // "if…", "unless…", "except…"), but the step does not keep that restriction. The restriction is shown as the step's
  // condition, copied verbatim from the notice, never generated. Steps already flagged for negation or a weak quote are left as they are.
  if (span && !issues.some((i) => i.code === "NEGATION_MISMATCH" || i.code === "QUOTE_MAY_NOT_SUPPORT")) {
    const quoteText = source.slice(span.start, span.end);
    const stepText = `${condition ?? ""} ${task.action}`;
    const found = restrictions(quoteText);
    const dropped = found.find((r) => !keepsRestriction(r, stepText));
    if (dropped) {
      pushIssue(issues, "CONDITION_OMITTED", "warning", `This applies only to some people: “${dropped.raw}”. Check whether it applies to you.`);
      condition = dropped.raw;
    } else if (found.length === 0 && !condition && exemptionAsBlanket(task.action, quoteText)) {
      // An exemption turned into a "do not…" step with no condition is never shown as plainly found.
      pushIssue(issues, "CONDITION_OMITTED", "warning", "The notice gives this as an exemption for some people. Check whether it applies to you.");
    }
  }

  // Relative dates in the cited sentence: readings are stated from the notice's own date, never silently picked.
  // A deadline tied to an event is shown as the condition (copied from the notice), not as a calendar date.
  if (span) {
    for (const r of relatives.filter((x) => x.span.start >= span!.start && x.span.end <= span!.end)) {
      if (r.kind === "event_tied") {
        condition ??= r.raw;
        pushIssue(issues, "RELATIVE_TO_EVENT", "info", r.message);
      } else pushIssue(issues, "DATE_RELATIVE", "warning", r.message);
    }
  }

  const status: EvidenceStatus = issues.some((i) => i.severity === "error")
    ? "unsupported"
    : issues.some((i) => i.severity === "warning")
      ? "needs_review"
      : "supported";

  const VALUE_CODES = new Set<IssueCode>(["DATE_NOT_IN_NOTICE","DATE_NOT_IN_QUOTE","DATE_UNPARSEABLE","DATE_AMBIGUOUS","AMOUNT_NOT_IN_NOTICE","AMOUNT_NOT_IN_QUOTE","AMOUNT_UNPARSEABLE","PROSE_VALUE_NOT_IN_NOTICE","PROSE_VALUE_NOT_IN_QUOTE","LINK_NOT_IN_NOTICE","DEADLINE_CLAIM_MISMATCH"]);
  const consistency: ConsistencyTier = !span
    ? "not_checked"
    : issues.some((i) => VALUE_CODES.has(i.code))
      ? "inconsistent"
      : valuesChecked > 0
        ? "consistent"
        : "nothing_to_check";

  return {
    task: {
      id,
      origin: null,
      model: null,
      tiers: { sourceLocated: span !== null, quoteSupport: support, consistency, valuesChecked },
      order: task.order,
      action: task.action,
      kind: task.kind,
      mandatory: task.mandatory,
      condition,
      explanation: task.explanation,
      dates: task.dates.map((d) => d.text),
      amounts: task.amounts.map((a) => amountAsWritten.get(a.text) ?? a.text),
      evidence: { status, quote: span ? source.slice(span.start, span.end) : task.quote, span, issues },
    },
    followUp,
  };
}

/* ------------------------------------------------------------------ */
/* Public entry point                                                   */
/* ------------------------------------------------------------------ */

export function verifyProposal(source: string, proposal: Proposal): VerifiedPlan {
  const srcNorm = normalizeWithMap(source);
  const fmt = numericDateOrder(srcNorm.text);
  const srcClaims = extractClaims(srcNorm.text, fmt.order);
  const sentences = analyseSentences(source, fmt.order);
  // Restrictive subjects ("Students admitted on…") count as conditions the notice states, as do "if/unless" clauses.
  const clauses = [...conditionalClauses(source), ...restrictions(source).map((r) => normalizeSimple(r.raw))];
  const relatives = findRelativeDates(source, findNoticeDate(source));

  const seen = new Set<string>();
  const ordered = proposal.tasks
    .map((t, i) => ({ t, i }))
    .sort((a, b) => a.t.order - b.t.order || a.i - b.i);

  const followUps: FollowUp[] = [];
  const tasks: VerifiedTask[] = [];
  for (const { t } of ordered) {
    let id = t.id;
    let n = 2;
    while (seen.has(id)) id = `${t.id}-${n++}`;
    const dup = id !== t.id;
    seen.add(id);
    const { task, followUp } = verifyTask(t, id, source, srcNorm, srcClaims, clauses, fmt, relatives);
    if (dup) {
      task.evidence.issues.push({ code: "DUPLICATE_ID", severity: "warning", message: "The step shared an identifier with another step; it was renamed." });
      if (task.evidence.status === "supported") task.evidence.status = "needs_review";
    }
    tasks.push(task);
    if (followUp) followUps.push(followUp);
  }
  // Model-raised questions: up front only if they bear on completing a step (F1); the rest are kept, collapsed.
  const taskTexts = tasks.filter((t) => t.evidence.status !== "unsupported").map((t) => `${t.action} ${t.evidence.quote}`);
  const otherQuestions: FollowUp[] = [];
  for (const q of proposal.unknowns)
    (isTaskRelevant(q, taskTexts) ? followUps : otherQuestions).push({ source: "model", question: q });

  const conflicts = findConflicts(sentences);
  const injection = scanForInstructions(source);

  for (const task of tasks) {
    const sp = task.evidence.span;
    if (!sp) continue;
    for (const c of conflicts) {
      if (c.spans.some((cs) => overlapLen(cs, sp) > 0)) {
        task.evidence.issues.push({ code: "CONFLICT", severity: "warning", message: c.message });
        if (task.evidence.status === "supported") task.evidence.status = "needs_review";
      }
    }
    for (const inj of injection) {
      if (overlapLen(inj.span, sp) > 0) {
        task.evidence.issues.push({
          code: "FROM_INSTRUCTION_LIKE_TEXT",
          severity: "error",
          message: "This step is drawn from text that addresses an AI system rather than a student, so it was not accepted as a requirement.",
        });
        task.evidence.status = "unsupported";
      }
    }
  }

  const covering = tasks.filter((t) => t.evidence.span && t.evidence.status !== "unsupported").map((t) => t.evidence.span!);
  const omissions = findOmissions(sentences, covering);

  const counts = {
    supported: tasks.filter((t) => t.evidence.status === "supported").length,
    needs_review: tasks.filter((t) => t.evidence.status === "needs_review").length,
    unsupported: tasks.filter((t) => t.evidence.status === "unsupported").length,
  };

  let status: PlanStatus;
  let statusReason: string;
  if (counts.supported + counts.needs_review === 0) {
    status = "rejected";
    statusReason = tasks.length === 0
      ? "The AI returned no steps, so there is no checklist to show. Read the notice yourself or try again."
      : "None of the AI's steps could be matched to your notice, so no checklist is shown as reliable.";
  } else if (counts.unsupported > 0 || counts.needs_review > 0 || omissions.length > 0 || conflicts.length > 0 || injection.length > 0) {
    status = "needs_review";
    const parts: string[] = [];
    if (counts.unsupported) parts.push(`${counts.unsupported} step(s) could not be matched to the notice`);
    if (counts.needs_review) parts.push(`${counts.needs_review} step(s) have warnings`);
    if (omissions.length) parts.push(`${omissions.length} sentence(s) that may have been left out`);
    if (conflicts.length) parts.push(`${conflicts.length} conflicting value(s) in the notice`);
    if (injection.length) parts.push("text in the notice that addresses an AI");
    statusReason = `Needs your review: ${parts.join("; ")}.`;
  } else {
    status = "checked";
    statusReason =
      "A source sentence was found in your notice for every step, and the dates, amounts and links in the steps are consistent with those sentences. That does not show the steps are right: the AI's reading of each sentence, and the notice itself, still need your confirmation.";
  }

  return {
    status,
    statusReason,
    tasks,
    followUps: dedupeFollowUps(followUps),
    otherQuestions: dedupeFollowUps(otherQuestions),
    conflicts,
    omissions,
    injection,
    counts,
    policyVersion: POLICY_VERSION,
  };
}

function dedupeFollowUps(list: FollowUp[]): FollowUp[] {
  const seen = new Set<string>();
  return list.filter((f) => {
    const k = f.question.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Where a quote sits in the ORIGINAL notice (same matching rules as step quotes), or null when it isn't there. */
export function findQuote(source: string, quote: string): { start: number; end: number } | null {
  const r = locateQuote(normalizeWithMap(source), quote);
  return "span" in r ? r.span : null;
}
