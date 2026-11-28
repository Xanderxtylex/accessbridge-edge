/**
 * RELATIVE DATES: deterministic rule, same spirit as ambiguous numeric dates. Pure; no browser or Node globals.
 *
 * "today", "tomorrow", "this/next <weekday>", "this/next week", "in N days", "within N hours/days (of X)".
 *  - If the notice states its own date, the candidate readings are computed from it and STATED; when more than one
 *    reading is reasonable, all are given. Nothing is silently picked.
 *  - Without a notice date, the expression cannot be pinned down and the wording says so.
 *  - A deadline tied to an event ("within 48 hours of allocation") is a condition, not a calendar date.
 */
import { extractDates, numericDateOrder } from "./extract";
import { normalizeWithMap, toOriginalSpan } from "./text";

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WD_RE = "(sunday|monday|tuesday|wednesday|thursday|friday|saturday)";
const NUM_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fourteen: 14, twenty: 20, thirty: 30 };
const NUM_RE = "(\\d{1,3}|a|an|one|two|three|four|five|six|seven|eight|nine|ten|fourteen|twenty|thirty)";

export interface NoticeDate {
  /** As written in the notice. */
  raw: string;
  /** UTC midnight of the notice date. */
  date: Date;
}

export type RelativeKind = "today" | "tomorrow" | "this_weekday" | "next_weekday" | "this_week" | "next_week" | "in_n" | "within_n" | "event_tied";

export interface RelativeFinding {
  kind: RelativeKind;
  /** Exactly as written in the source. */
  raw: string;
  /** Span in the ORIGINAL source string. */
  span: { start: number; end: number };
  /** Calendar readings computed from the notice date (empty when there is no notice date, or for event-tied). */
  readings: string[];
  /** Plain-language statement for the user (checklist and Basic mode use the same wording). */
  message: string;
}

const DAY = 86_400_000;
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
export const formatLong = (d: Date) => `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const formatShort = (d: Date, withYear: boolean) => `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${withYear ? ` ${d.getUTCFullYear()}` : ""}`;

/**
 * The notice's own date: a date on a line that says "date", "dated", "issued" or "posted", or a line near the top
 * that is only a date. Ambiguous numeric dates and dates without a year are not used as an anchor.
 */
export function findNoticeDate(source: string): NoticeDate | null {
  const order = numericDateOrder(normalizeWithMap(source).text).order;
  const lines = source.split("\n");
  const found: { raw: string; date: Date; labelled: boolean; lineNo: number }[] = [];
  lines.forEach((line, lineNo) => {
    const nm = normalizeWithMap(line);
    const dates = extractDates(nm.text, order);
    const labelled = /\b(date|dated|issued|posted|published)\b/.test(nm.text);
    const onlyDate = dates.length === 1 && dates[0].end - dates[0].start >= nm.text.replace(/[^a-z0-9]/g, "").length * 0.6 && lineNo < 6;
    if ((labelled || onlyDate) && dates.length > 0) {
      const d = dates[0];
      const [y, m, dd] = d.key.split("-");
      if (!d.ambiguous && y !== "????") {
        const sp = toOriginalSpan(nm, d.start, d.end);
        found.push({ raw: line.slice(sp.start, sp.end), date: new Date(Date.UTC(Number(y), Number(m) - 1, Number(dd))), labelled, lineNo });
      }
    }
  });
  const pick = found.find((f) => f.labelled) ?? found[0];
  return pick ? { raw: pick.raw, date: pick.date } : null;
}

const toNum = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUM_WORDS[s]);

interface Match {
  kind: RelativeKind;
  start: number;
  end: number;
  weekday?: number;
  n?: number;
  unit?: string;
  event?: string;
}

function scan(norm: string): Match[] {
  const out: Match[] = [];
  const used: { start: number; end: number }[] = [];
  const add = (m: RegExpMatchArray, x: Omit<Match, "start" | "end">) => {
    const start = m.index!;
    const end = start + m[0].length;
    if (used.some((u) => start < u.end && u.start < end)) return;
    used.push({ start, end });
    out.push({ ...x, start, end });
  };
  // Event-tied first, so "within 48 hours of allocation" is not also read as a calendar offset.
  for (const m of norm.matchAll(new RegExp(`\\bwithin ${NUM_RE} (working days?|business days?|hours?|days?|weeks?) (?:of|after|from|following) (?!(?:this|the) (?:notice|date)\\b|today\\b)([a-z][a-z' -]{2,60}?)(?=[,.;:)]|$| and | or | to | at )`, "g")))
    add(m, { kind: "event_tied", n: toNum(m[1]), unit: m[2], event: m[3].trim() });
  for (const m of norm.matchAll(new RegExp(`\\bwithin ${NUM_RE} (working days?|business days?|days?|weeks?)\\b`, "g")))
    add(m, { kind: "within_n", n: toNum(m[1]), unit: m[2] });
  for (const m of norm.matchAll(new RegExp(`\\bin ${NUM_RE} (days?|weeks?)(?:'? time)?\\b`, "g"))) add(m, { kind: "in_n", n: toNum(m[1]), unit: m[2] });
  for (const m of norm.matchAll(new RegExp(`\\b(?:this coming|coming|this) ${WD_RE}\\b`, "g")))
    add(m, { kind: "this_weekday", weekday: WEEKDAYS.indexOf(m[1][0].toUpperCase() + m[1].slice(1)) });
  for (const m of norm.matchAll(new RegExp(`\\bnext ${WD_RE}\\b`, "g")))
    add(m, { kind: "next_weekday", weekday: WEEKDAYS.indexOf(m[1][0].toUpperCase() + m[1].slice(1)) });
  for (const m of norm.matchAll(/\bthis week\b/g)) add(m, { kind: "this_week" });
  for (const m of norm.matchAll(/\bnext week\b/g)) add(m, { kind: "next_week" });
  for (const m of norm.matchAll(/\btomorrow\b/g)) add(m, { kind: "tomorrow" });
  for (const m of norm.matchAll(/\b(today|tonight)\b/g)) add(m, { kind: "today" });
  return out.sort((a, b) => a.start - b.start);
}

function describe(m: Match, raw: string, nd: NoticeDate | null): { readings: string[]; message: string } {
  if (m.kind === "event_tied")
    return {
      readings: [],
      message: `This deadline is counted from an event (“${raw}”), not from a calendar date, so it is shown as a condition — confirm the exact time with the issuer.`,
    };
  if (!nd) return { readings: [], message: `The notice gives a relative date (“${raw}”) but no date of its own, so it can't be pinned down — confirm with the issuer.` };
  const base = nd.date;
  const wd = WEEKDAYS[base.getUTCDay()];
  const ctx = `the notice is dated ${nd.raw}, which is a ${wd}`;
  const one = (d: Date) => ({ readings: [formatLong(d)], message: `This most likely means ${formatLong(d)}, counted from the notice's date (${ctx}) — confirm with the issuer.` });
  const two = (a: Date, b: Date) => ({ readings: [formatLong(a), formatLong(b)], message: `This could mean ${formatLong(a)} or ${formatLong(b)} (${ctx}) — confirm with the issuer.` });
  const ahead = (target: number) => ((target - base.getUTCDay() + 7) % 7) || 7; // 1..7 days after the notice date
  switch (m.kind) {
    case "today":
      return one(base);
    case "tomorrow":
      return one(addDays(base, 1));
    case "this_weekday":
      // Same weekday as the notice: the notice's own day, or a week later. Otherwise the coming one.
      return m.weekday === base.getUTCDay() ? two(base, addDays(base, 7)) : one(addDays(base, ahead(m.weekday!)));
    case "next_weekday": {
      const first = addDays(base, ahead(m.weekday!));
      return two(first, addDays(first, 7));
    }
    case "this_week":
    case "next_week": {
      const mon = addDays(base, -((base.getUTCDay() + 6) % 7) + (m.kind === "next_week" ? 7 : 0));
      const sun = addDays(mon, 6);
      const r = `the week of ${formatShort(mon, mon.getUTCFullYear() !== sun.getUTCFullYear())} to ${formatLong(sun)}`;
      return { readings: [r], message: `This most likely means ${r}, counted from the notice's date (${ctx}) — confirm with the issuer.` };
    }
    case "in_n":
    case "within_n": {
      const unit = m.unit ?? "days";
      if (/working|business/.test(unit))
        return { readings: [], message: `“${raw}” counts working days from the notice's date (${ctx}); holidays can change the end date — confirm with the issuer.` };
      const days = (m.n ?? 0) * (/week/.test(unit) ? 7 : 1);
      const d = addDays(base, days);
      return {
        readings: [formatLong(d)],
        message: `${m.kind === "within_n" ? "If counted from the notice's date, this ends on" : "This most likely means"} ${formatLong(d)} (${ctx}) — confirm with the issuer.`,
      };
    }
  }
  return { readings: [], message: "" };
}

/** Every relative date expression in `text`, with spans offset by `base` (for use on a sentence of a larger source). */
export function findRelativeDates(text: string, notice: NoticeDate | null, base = 0): RelativeFinding[] {
  const nm = normalizeWithMap(text);
  return scan(nm.text).map((m) => {
    const sp = toOriginalSpan(nm, m.start, m.end);
    const raw = text.slice(sp.start, sp.end);
    return { kind: m.kind, raw, span: { start: base + sp.start, end: base + sp.end }, ...describe(m, raw, notice) };
  });
}
