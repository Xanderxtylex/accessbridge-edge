import { describe, expect, it } from "vitest";
import { extractFacts } from "@/core/facts";
import { findNoticeDate, findRelativeDates } from "@/core/relative";

const dated = (body: string, date = "24/04/2022") => `HARBOURVIEW RESIDENTS' ASSOCIATION\nDate: ${date}\n${body}`;
const find = (src: string) => findRelativeDates(src, findNoticeDate(src));

describe("findNoticeDate", () => {
  it("uses a labelled date", () => {
    expect(findNoticeDate(dated("Pay by Friday."))?.raw).toBe("24/04/2022");
  });
  it("uses a date-only line near the top", () => {
    expect(findNoticeDate("CLUB NOTICE\n12 March 2026\nBring your card tomorrow.")?.raw).toBe("12 March 2026");
  });
  it("does not anchor on an ambiguous numeric date or a date without a year", () => {
    expect(findNoticeDate("Date: 03/04/2022\nCome tomorrow.")).toBeNull();
    expect(findNoticeDate("Date: 3 April\nCome tomorrow.")).toBeNull();
  });
  it("does not treat a deadline in the body as the notice date", () => {
    expect(findNoticeDate("CLUB NOTICE\nAll members must pay the levy by 30 May 2026 or next week at the latest.")).toBeNull();
  });
});

describe("findRelativeDates", () => {
  it("weekday equal to the notice's weekday: both readings stated (owner's case)", () => {
    const [f] = find(dated("All members must attend this Sunday at 7:00 P.M."));
    expect(f.raw).toBe("this Sunday");
    expect(f.readings).toEqual(["Sunday 24 April 2022", "Sunday 1 May 2022"]);
    expect(f.message).toBe(
      "This could mean Sunday 24 April 2022 or Sunday 1 May 2022 (the notice is dated 24/04/2022, which is a Sunday) — confirm with the issuer.",
    );
  });
  it("this <other weekday>: the coming one, stated with its basis", () => {
    const [f] = find(dated("Submit the form this Friday."));
    expect(f.readings).toEqual(["Friday 29 April 2022"]);
    expect(f.message).toMatch(/^This most likely means Friday 29 April 2022, counted from the notice's date/);
  });
  it("next <weekday>: two readings", () => {
    const [f] = find(dated("Bring the receipt next Friday."));
    expect(f.readings).toEqual(["Friday 29 April 2022", "Friday 6 May 2022"]);
  });
  it("today, tomorrow, in N days, this week, next week", () => {
    const fs = find(dated("Register today. Pay tomorrow. Return the key in 3 days. Classes start this week and exams next week."));
    expect(fs.map((f) => [f.kind, f.readings[0]])).toEqual([
      ["today", "Sunday 24 April 2022"],
      ["tomorrow", "Monday 25 April 2022"],
      ["in_n", "Wednesday 27 April 2022"],
      ["this_week", "the week of Monday 18 April to Sunday 24 April 2022"],
      ["next_week", "the week of Monday 25 April to Sunday 1 May 2022"],
    ]);
  });
  it("no notice date: cannot be pinned down", () => {
    const [f] = findRelativeDates("All members must attend this Sunday at 7:00 P.M.", null);
    expect(f.readings).toEqual([]);
    expect(f.message).toBe("The notice gives a relative date (“this Sunday”) but no date of its own, so it can't be pinned down — confirm with the issuer.");
  });
  it("event-tied deadline is a condition, not a calendar date", () => {
    const [f] = find(dated("Pay the fee within 48 hours of allocation."));
    expect(f.kind).toBe("event_tied");
    expect(f.raw).toBe("within 48 hours of allocation");
    expect(f.readings).toEqual([]);
    const [g] = find(dated("Successful applicants must pay within seven days of the allocation results."));
    expect(g.kind).toBe("event_tied");
  });
  it("within N days with no event is counted from the notice date, said as such", () => {
    const [f] = find(dated("Return the form within 14 days."));
    expect(f.kind).toBe("within_n");
    expect(f.message).toMatch(/^If counted from the notice's date, this ends on Sunday 8 May 2022/);
  });
  it("spans point into the original text", () => {
    const src = dated("All members must attend THIS  Sunday.");
    const [f] = find(src);
    expect(src.slice(f.span.start, f.span.end)).toBe("THIS  Sunday");
  });
});

describe("Basic mode lists relative dates with the same wording", () => {
  it("relative_date fact", () => {
    const sheet = extractFacts(dated("All members must attend this Sunday at 7:00 P.M."));
    const f = sheet.facts.find((x) => x.kind === "relative_date")!;
    expect(f.text).toBe("this Sunday");
    expect(f.needsReview).toBe(true);
    expect(f.reading).toBe(
      "This could mean Sunday 24 April 2022 or Sunday 1 May 2022 (the notice is dated 24/04/2022, which is a Sunday) — confirm with the issuer.",
    );
  });
});
