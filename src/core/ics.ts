/**
 * Calendar export (.ics), pure. Only steps the verifier did not reject, and only dates that are unambiguous and carry
 * a year, become all-day events. Ambiguous or inferred numeric dates, relative dates and dates without a year are left out and
 * counted, so the UI can say so. Nothing here guesses a date.
 */
import { extractDates, numericDateOrder } from "./extract";
import type { VerifiedTask } from "./schema";
import { normalizeSimple } from "./text";

export interface IcsResult {
  ics: string | null;
  events: number;
  skipped: number;
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

export function buildIcs(notice: string, tasks: VerifiedTask[], stamp = new Date()): IcsResult {
  const order = numericDateOrder(normalizeSimple(notice)).order;
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AccessBridge Edge//Checklist//EN", "CALSCALE:GREGORIAN"];
  const dtstamp = stamp.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  let events = 0;
  let skipped = 0;
  for (const t of tasks) {
    if (t.evidence.status === "unsupported") continue;
    for (const raw of t.dates) {
      const d = extractDates(normalizeSimple(raw), order)[0];
      // Inferred readings (format settled by other dates in the notice) are stated in the checklist but not committed
      // to a calendar silently.
      if (!d || d.ambiguous || d.inferred || d.key.startsWith("????")) {
        skipped++;
        continue;
      }
      const ymd = d.key.replace(/-/g, "");
      const next = new Date(Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6)) - 1, Number(ymd.slice(6, 8)) + 1));
      const end = next.toISOString().slice(0, 10).replace(/-/g, "");
      events++;
      lines.push(
        "BEGIN:VEVENT",
        `UID:${ymd}-${t.id}-${events}@accessbridge.edge`,
        `DTSTAMP:${dtstamp}`,
        `DTSTART;VALUE=DATE:${ymd}`,
        `DTEND;VALUE=DATE:${end}`,
        `SUMMARY:${esc(t.action)}`,
        `DESCRIPTION:${esc(`From your notice: “${t.evidence.quote}”. Check the details with whoever sent it.`)}`,
        "END:VEVENT",
      );
    }
  }
  lines.push("END:VCALENDAR");
  return { ics: events ? lines.join("\r\n") + "\r\n" : null, events, skipped };
}
