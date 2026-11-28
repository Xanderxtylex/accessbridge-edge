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
  /** True for numeric day/month forms where day<=12 and month<=12 and they differ. */
  ambiguous: boolean;
}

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
const overlaps = (r: Range[], s: number, e: number) => r.some((x) => s < x.end && e > x.start);

export function extractDates(text: string): DateClaim[] {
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
  // 05/12/2026 (day-first, the Nigerian convention)
  for (const m of text.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/g)) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    if (validDay(d, mo)) push(m as RegExpExecArray, dateKey(m[3], mo, d), d <= 12 && mo <= 12 && d !== mo);
  }
  return found.sort((a, b) => a.start - b.start);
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

export function extractClaims(text: string): ClaimSet {
  const emails = extractEmails(text);
  const urls = extractUrls(text);
  return {
    dates: extractDates(text),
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

export function hasDateKey(set: { key: string }[], key: string): boolean {
  return set.some((c) => dateKeysMatch(c.key, key));
}
