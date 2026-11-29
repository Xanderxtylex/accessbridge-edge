import { describe, expect, it } from "vitest";
import { checkAnswer } from "@/core/ask";
import { CLEAN_NOTICE } from "@/fixtures/notices";

const j = (answer: string, quote: string) => JSON.stringify({ answer, quote });

describe("Ask about this notice: code decides", () => {
  it("found: the quote is in the notice and the answer's values are in the quote", () => {
    const v = checkAnswer(CLEAN_NOTICE, j("The fee is ₦25,000, paid at the bursary.", "Students must pay the registration fee of ₦25,000 at the bursary before they can register."));
    expect(v.kind).toBe("found");
  });
  it("not said: empty answer or quote", () => {
    expect(checkAnswer(CLEAN_NOTICE, j("", "")).kind).toBe("not_said");
    expect(checkAnswer(CLEAN_NOTICE, j("Yes", "")).kind).toBe("not_said");
  });
  it("an answer whose quote isn't in the notice is never shown", () => {
    const v = checkAnswer(CLEAN_NOTICE, j("Parking is free.", "Parking is free for all students."));
    expect(v.kind).toBe("not_said");
    expect(v.kind === "not_said" && v.note).toMatch(/couldn't be found/);
  });
  it("an invented amount is flagged 'check', not 'found'", () => {
    const v = checkAnswer(CLEAN_NOTICE, j("The fee is ₦30,000.", "Students must pay the registration fee of ₦25,000 at the bursary before they can register."));
    expect(v.kind).toBe("check");
  });
  it("unparseable output is not shown", () => {
    expect(checkAnswer(CLEAN_NOTICE, "sure!").kind).toBe("not_said");
  });
});
