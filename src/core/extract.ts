/**
 * Deterministic extraction of checkable claims (dates, amounts, links, e-mails)
 * from text. Operates on text already normalised by `normalizeWithMap`
 * (lower-case, collapsed whitespace).
 */

export interface Claim {
  raw: string;
  /** Canonical comparison key. */
  key: string;
  start: number;
  end: number;
}

export interface DateClaim extends Claim {
  /** True for a numeric date that reads differently day-first and month-first, when the notice does not settle the format. */
  ambiguous: boolean;
  /** The other reading's key when ambiguous (month-first if `key` is day-first). */
  alt?: string;
  /** True when a numeric date would be ambiguous but the notice settles the format (see numericDateOrder). */
  inferred?: boolean;
}

/** How numeric dates (a/b/yyyy) are read: day-first, month-first, or not settled by the notice. */
export type NumericOrder = "dmy" | "mdy" | null;

export interface ClaimSet {
  dates: DateClaim[];
  amounts: Claim[];
  urls: Claim[];
  emails: Claim[];
}

const MONTHS: Record<string, number> = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4,
  may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8,
  september: 9, sept: 9, sep: 9, october: 10, oct: 10, november: 11, nov: 11,
  december: 12, dec: 12,
};
const MONTH_RE =
  "(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)";

const pad = (n: number) => String(n).padStart(2, "0");
const validDay = (d: number, m: number) => d >= 1 && d <= 31 && m >= 1 && m <= 12;
const dateKey = (y: string | undefined, m: number, d: number) => `${y ?? "????"}-${pad(m)}-${pad(d)}`;

interface Range { start: number; end: number }
const NUMERIC = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/g;
const overlaps = (r: Range[], s: number, e: number) => r.some((x) => s < x.end && e > x.start);

export function extractDates(text: string, order: NumericOrder = null): DateClaim[] {
  const found: DateClaim[] = [];
  const used: Range[] = [];
  const push = (m: RegExpExecArray, key: string, ambiguous: boolean) => {
    const start = m.index;
    const end = m.index + m[0].length;
    if (overlaps(used, start, end)) return;
    used.push({ start, end });
    found.push({ raw: m[0], key, start, end, ambiguous });
  };

  // ISO 2026-12-05
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (validDay(d, mo)) push(m as RegExpExecArray, dateKey(m[1], mo, d), false);
  }
  // 5th December 2026 / 5 dec / 5th of december, 2026
  const dmy = new RegExp(
    `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?${MONTH_RE}\\b\\.?(?:,?\\s*(\\d{4})(?!\\d))?`,
    "g",
  );
  for (const m of text.matchAll(dmy)) {
    const d = Number(m[1]);
    const mo = MONTHS[m[2]];
    if (validDay(d, mo)) push(m as RegExpExecArray, dateKey(m[3], mo, d), false);
  }
  // December 5, 2026 / dec 5th
  const mdy = new RegExp(
    `\\b${MONTH_RE}\\b\\.?\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,?\\s*(\\d{4})(?!\\d))?`,
    "g",
  );
  for (const m of text.matchAll(mdy)) {
    const d = Number(m[2]);
    const mo = MONTHS[m[1]];
    if (validDay(d, mo)) push(m as RegExpExecArray, dateKey(m[3], mo, d), false);
  }
  // 05/12/2026: day-first unless the notice settles month-first; never silently when both readings are valid.
  for (const m of text.matchAll(NUMERIC)) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const [d, mo] = order === "mdy" ? [b, a] : [a, b];
    if (!validDay(d, mo)) continue;
    const bothReadings = a <= 12 && b <= 12 && a !== b;
    const start = m.index;
    const end = m.index + m[0].length;
    if (overlaps(used, start, end)) continue;
    used.push({ start, end });
    found.push({
      raw: m[0],
      key: dateKey(m[3], mo, d),
      start,
      end,
      ambiguous: bothReadings && order === null,
      alt: bothReadings && order === null ? dateKey(m[3], d, mo) : undefined,
      inferred: bothReadings && order !== null,
    });
  }
  return found.sort((a, b) => a.start - b.start);
}

/**
 * Decide from the WHOLE notice how numeric dates are written. Evidence, strongest first: an explicit format
 * ("DD/MM/YYYY"), unambiguous numeric dates (25/12/2026 is day-first; 12/25/2026 month-first), then the order of
 * dates written with month names ("5 December 2026" vs "December 5, 2026"). Mixed evidence settles nothing.
 * `text` must already be normalised (lower case).
 */
export function numericDateOrder(text: string): { order: NumericOrder; reason: string | null } {
  if (/\bdd[/.-]mm[/.-]yy(?:yy)?\b/.test(text)) return { order: "dmy", reason: "the notice states the format DD/MM/YYYY" };
  if (/\bmm[/.-]dd[/.-]yy(?:yy)?\b/.test(text)) return { order: "mdy", reason: "the notice states the format MM/DD/YYYY" };
  let dmy: string | null = null;
  let mdy: string | null = null;
  for (const m of text.matchAll(NUMERIC)) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a > 12 && a <= 31 && b <= 12) dmy ??= m[0];
    if (b > 12 && b <= 31 && a <= 12) mdy ??= m[0];
  }
  if (dmy && !mdy) return { order: "dmy", reason: `other dates in this notice (such as “${dmy}”) are written day first` };
  if (mdy && !dmy) return { order: "mdy", reason: `other dates in this notice (such as “${mdy}”) are written month first` };
  if (dmy && mdy) return { order: null, reason: null };
  const wordsDmy = new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_RE}\\b`).test(text);
  const wordsMdy = new RegExp(`\\b${MONTH_RE}\\b\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b`).test(text);
  if (wordsDmy && !wordsMdy) return { order: "dmy", reason: "dates written with month names in this notice put the day first" };
  if (wordsMdy && !wordsDmy) return { order: "mdy", reason: "dates written with month names in this notice put the month first" };
  return { order: null, reason: null };
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-12-03" -> "3 December 2026"; "????-12-03" -> "3 December". */
export function formatDateKey(key: string): string {
  const [y, m, d] = key.split("-");
  return `${Number(d)} ${MONTH_NAMES[Number(m) - 1]}${y === "????" ? "" : ` ${y}`}`;
}

/** Two date claims denote the same date under any reading either of them allows. */
export function sameDate(a: { key: string; alt?: string }, b: { key: string; alt?: string }): boolean {
  const ak = [a.key, a.alt].filter((x): x is string => !!x);
  const bk = [b.key, b.alt].filter((x): x is string => !!x);
  return ak.some((x) => bk.some((y) => dateKeysMatch(x, y)));
}

const CURRENCY_PREFIX: Record<string, string> = {
  "₦": "NGN", ngn: "NGN", n: "NGN", "#": "NGN", usd: "USD", "us$": "USD", $: "USD",
  "£": "GBP", gbp: "GBP", "€": "EUR", eur: "EUR",
};

function scale(num: number, suffix: string | undefined): number {
  if (!suffix) return num;
  if (suffix === "k" || suffix === "thousand") return num * 1_000;
  if (suffix === "m" || suffix === "million") return num * 1_000_000;
  return num;
}

export function extractAmounts(text: string): Claim[] {
  const found: Claim[] = [];
  const used: Range[] = [];
  const add = (m: RegExpExecArray, cur: string, num: string, suffix?: string) => {
    const value = scale(Number(num.replace(/,/g, "")), suffix);
    if (!Number.isFinite(value)) return;
    const start = m.index;
    const end = m.index + m[0].length;
    if (overlaps(used, start, end)) return;
    used.push({ start, end });
    found.push({ raw: m[0], key: `${cur}:${value}`, start, end });
  };
  const SUFFIX = "(?:\\s?(k|m|million|thousand)\\b)?";
  // ₦25,000 / ngn 25,000 / n25000 / $50 / usd 50
  const prefixed = new RegExp(
    `(?:(?<![a-z0-9])(₦|ngn|usd|us\\$|gbp|eur|n(?=\\s?\\d)|#|\\$|£|€))\\s?(\\d[\\d,]*(?:\\.\\d+)?)${SUFFIX}`,
    "g",
  );
  for (const m of text.matchAll(prefixed)) add(m as RegExpExecArray, CURRENCY_PREFIX[m[1]], m[2], m[3]);
  // 25,000 naira / 25000 ngn
  const suffixed = /(\d[\d,]*(?:\.\d+)?)\s?(naira|ngn)\b/g;
  for (const m of text.matchAll(suffixed)) add(m as RegExpExecArray, "NGN", m[1]);
  return found.sort((a, b) => a.start - b.start);
}

export function extractUrls(text: string): Claim[] {
  const out: Claim[] = [];
  for (const m of text.matchAll(/\b(?:https?:\/\/|www\.)[^\s)<>\]"']+/g)) {
    const raw = m[0].replace(/[.,;:!?]+$/, "");
    const key = raw.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
    out.push({ raw, key, start: m.index!, end: m.index! + raw.length });
  }
  return out;
}

export function extractEmails(text: string): Claim[] {
  const out: Claim[] = [];
  for (const m of text.matchAll(/\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/g)) {
    out.push({ raw: m[0], key: m[0], start: m.index!, end: m.index! + m[0].length });
  }
  return out;
}

/** Bare domains such as portal.example.edu.ng (not preceded by @ or a scheme). */
function extractBareDomains(text: string, emails: Claim[], urls: Claim[]): Claim[] {
  const out: Claim[] = [];
  const re = /(?<![@\w./-])((?:[a-z0-9-]+\.)+(?:com|org|net|edu|gov|ng|ac|io|example))(?:\/[^\s)<>\]"']*)?(?![\w@-])/g;
  for (const m of text.matchAll(re)) {
    const start = m.index!;
    const end = start + m[0].length;
    if ([...emails, ...urls].some((c) => start < c.end && end > c.start)) continue;
    const raw = m[0].replace(/[.,;:!?]+$/, "");
    out.push({ raw, key: raw.replace(/\/+$/, ""), start, end: start + raw.length });
  }
  return out;
}

export function extractClaims(text: string, order: NumericOrder = null): ClaimSet {
  const emails = extractEmails(text);
  const urls = extractUrls(text);
  return {
    dates: extractDates(text, order),
    amounts: extractAmounts(text),
    urls: [...urls, ...extractBareDomains(text, emails, urls)],
    emails,
  };
}

/** Date keys match when equal, or when either side has no year and month-day match. */
export function dateKeysMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const [ay, ...ar] = a.split("-");
  const [by, ...br] = b.split("-");
  return ar.join("-") === br.join("-") && (ay === "????" || by === "????");
}

export function hasDateKey(set: { key: string; alt?: string }[], key: string | { key: string; alt?: string }): boolean {
  const k = typeof key === "string" ? { key } : key;
  return set.some((c) => sameDate(c, k));
}
