import { describe, expect, it } from "vitest";
import { buildIcs } from "@/core/ics";
import { verifyProposal } from "@/core/verify";

const notice = [
  "Students must submit the form by 5 December 2026.",
  "Pay the fee by 03/04/2026.",
  "Bring your card this Friday.",
].join("\n");
const task = (id: string, action: string, quote: string, dates: string[]) => ({
  id, order: 1, action, kind: "deadline" as const, mandatory: true, deadline: dates.length ? ("stated" as const) : ("not_applicable" as const),
  dates: dates.map((text) => ({ text })), amounts: [], condition: null, quote, explanation: "",
});

describe("calendar export", () => {
  it("only unambiguous dates with a year become events; ambiguous ones are skipped, never guessed", () => {
    const plan = verifyProposal(notice, {
      tasks: [
        task("t1", "Submit the form", "Students must submit the form by 5 December 2026.", ["5 December 2026"]),
        task("t2", "Pay the fee", "Pay the fee by 03/04/2026.", ["03/04/2026"]),
      ],
      unknowns: [],
    });
    const r = buildIcs(notice, plan.tasks, new Date("2026-11-29T10:00:00Z"));
    expect(r.events).toBe(1);
    expect(r.skipped).toBe(1);
    expect(r.ics).toContain("DTSTART;VALUE=DATE:20261205");
    expect(r.ics).toContain("DTEND;VALUE=DATE:20261206");
    expect(r.ics).toContain("SUMMARY:Submit the form");
    expect(r.ics!.split("\r\n")[0]).toBe("BEGIN:VCALENDAR");
  });
  it("no events -> no file", () => {
    const plan = verifyProposal(notice, { tasks: [task("t3", "Bring your card", "Bring your card this Friday.", [])], unknowns: [] });
    expect(buildIcs(notice, plan.tasks).ics).toBeNull();
  });
});
