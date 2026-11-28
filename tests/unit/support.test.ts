import { describe, expect, it } from "vitest";
import {
  SUPPORT_THRESHOLD,
  conditionFromSource,
  conditionalClauses,
  coverage,
  isTaskRelevant,
  keyTerms,
  quoteSupport,
  stem,
} from "@/core/support";
import * as F from "@/fixtures/notices";
import type { Proposal } from "@/core/schema";

describe("stem / keyTerms", () => {
  it("folds regular and irregular forms", () => {
    expect(stem("finds")).toBe(stem("find"));
    expect(stem("found")).toBe("find");
    expect(stem("paid")).toBe(stem("pay"));
    expect(stem("payment")).toBe(stem("pay"));
    expect(stem("submitted")).toBe(stem("submit"));
    expect(stem("uploading")).toBe(stem("upload"));
  });
  it("drops stop words and generic notice words, splits hyphens, keeps numbers", () => {
    expect(keyTerms("All students must pay the ₦25,000 fee")).toEqual(["pay", "25000", "fee"]);
    expect(keyTerms("direct-entry")).toEqual(["direct", "entry"]);
  });
  it("matches derivations by shared stem prefix", () => {
    expect(coverage(keyTerms("register now"), keyTerms("registration"), 1)).toBe(0.5);
  });
  it("does not judge a step with fewer than two key terms", () => {
    expect(quoteSupport("Pay", "Students must pay the fee").verdict).toBe("not_judged");
  });
});

describe("quote support threshold (measured on the fixtures)", () => {
  // Every hand-labelled correct pairing in the fixtures must clear the threshold; the observed F1 failure must not.
  const correct: { notice: string; proposal: Proposal }[] = [
    { notice: F.CLEAN_NOTICE, proposal: F.GOOD_PROPOSAL },
    { notice: F.CONTRADICTORY_NOTICE, proposal: F.CONTRADICTORY_PROPOSAL },
  ];
  const scores = correct.flatMap((c) => c.proposal.tasks.map((t) => ({ id: t.id, s: quoteSupport(t.action, t.quote).score })));

  it("all correct pairings score at or above the threshold", () => {
    for (const { s } of scores) if (s !== null) expect(s).toBeGreaterThanOrEqual(SUPPORT_THRESHOLD);
    // lowest correct score in the fixtures is 0.57 (late-registration paraphrase); recorded so a change is noticed
    expect(Math.min(...scores.map((x) => x.s ?? 1))).toBeCloseTo(4 / 7, 2);
  });
  it("the observed F1 failure (reward sentence cited for 'hand back the wallet') scores below it", () => {
    const r = quoteSupport(
      "Hand back the found wallet to the Office",
      "The student who returns the wallet will be rewarded by the school authorities and a free lunch voucher from the cafeteria would be provided",
    );
    expect(r.verdict).toBe("weak");
    expect(r.score).toBeCloseTo(0.2, 2);
  });
});

describe("conditions", () => {
  const src =
    "Students with outstanding results must visit the Examinations Office. The student who returns the wallet will be rewarded. If you find the wallet, hand it to the office.";
  const clauses = conditionalClauses(src);
  it("extracts clauses from conditional cues only up to the main verb", () => {
    expect(clauses).toContain("students with outstanding results");
    expect(clauses).toContain("student who returns the wallet");
    expect(clauses).toContain("if you find the wallet");
  });
  it("keeps a condition stated as a condition and drops a consequence restated as one", () => {
    expect(conditionFromSource("Only if you have outstanding results", clauses)).toBe(true);
    expect(conditionFromSource("If you find the wallet", clauses)).toBe(true);
    expect(conditionFromSource("The student who returns the wallet will be rewarded", clauses)).toBe(false);
    expect(conditionFromSource("Only if applicable", clauses)).toBe(false);
  });
});

describe("follow-up relevance", () => {
  const tasks = ["Hand the wallet back to the Student Affairs Office If any of the students finds the wallet"];
  it("keeps questions about completing a step", () => {
    expect(isTaskRelevant("Where is the Student Affairs Office?", tasks)).toBe(true);
    expect(isTaskRelevant("By when should the wallet be returned?", tasks)).toBe(true);
  });
  it("sets aside questions about past events that do not affect any step", () => {
    expect(isTaskRelevant("What specific time on 11/03/2026 was the wallet lost?", tasks)).toBe(false);
  });
  it("sets aside completion questions unrelated to every step", () => {
    expect(isTaskRelevant("Where is the library?", tasks)).toBe(false);
  });
});

describe("negation polarity", () => {
  it("flags either direction and ignores deadline idioms", async () => {
    const { isNegated, negationMismatch } = await import("@/core/support");
    expect(negationMismatch("Pay the fee", "Students on scholarship are exempt from paying the fee")).toBe(true);
    expect(negationMismatch("Do not pay the fee", "All students must pay the fee")).toBe(true);
    expect(negationMismatch("You must not bring phones", "Phones must not be brought into the hall")).toBe(false);
    expect(negationMismatch("Pay without delay", "Pay the fee")).toBe(false);
    expect(isNegated("Submit no later than 4 May 2026")).toBe(false);
    expect(isNegated("Bring your ID card, unless you have a staff pass")).toBe(true);
  });
});
