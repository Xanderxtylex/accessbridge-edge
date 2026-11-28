import { describe, expect, it } from "vitest";
import { extractFacts, factsToSpeech } from "@/core/facts";
import { CLEAN_NOTICE } from "@/fixtures/notices";

describe("basic mode: deterministic facts with source sentences", () => {
  it("finds dates, amounts and links tied to the original text", () => {
    const sheet = extractFacts(CLEAN_NOTICE);
    const dates = sheet.facts.filter((f) => f.kind === "date").map((f) => f.reading);
    expect(dates).toContain("12 December 2026");
    const amounts = sheet.facts.filter((f) => f.kind === "amount").map((f) => f.text);
    expect(amounts).toEqual(["₦25,000", "₦10,000"]);
    for (const f of sheet.facts) {
      expect(CLEAN_NOTICE.slice(f.span.start, f.span.end)).toBe(f.text);
      expect(CLEAN_NOTICE.slice(f.sentence.start, f.sentence.end)).toBe(f.sentence.text);
    }
  });
  it("applies the ambiguous-date rule and keeps currency symbols as written", () => {
    const sheet = extractFacts("Submit the form by 03/12/2026. The fee is £40 or €45 or USD 50.");
    const d = sheet.facts.find((f) => f.kind === "date")!;
    expect(d.needsReview).toBe(true);
    expect(d.reading).toBe("This date could mean 3 December 2026 or 12 March 2026 — confirm with the issuer.");
    expect(sheet.facts.filter((f) => f.kind === "amount").map((f) => f.text)).toEqual(["£40", "€45", "USD 50"]);
  });
  it("states an inferred format and why", () => {
    const sheet = extractFacts("Return it by 03/12/2026. Closed on 12/25/2026.");
    expect(sheet.dateFormat.order).toBe("mdy");
    expect(sheet.facts.find((f) => f.text === "03/12/2026")!.reading).toMatch(/^12 March 2026 \(read this way because other dates/);
  });
  it("speech lines cover only sentences with facts, in order", () => {
    const lines = factsToSpeech(extractFacts(CLEAN_NOTICE));
    expect(lines[0]).toMatch(/12 December 2026/);
    expect(lines.every((l) => l.includes(" — "))).toBe(true);
  });
});
