import { describe, expect, it } from "vitest";
import { labelSpans, scorePlan } from "@/core/evalscore";
import { verifyProposal } from "@/core/verify";
import { EVAL_CASES } from "@/fixtures/eval";
import { CLEAN_NOTICE, GOOD_PROPOSAL, OMITS_FEE_AND_EXEMPTION_PROPOSAL } from "@/fixtures/notices";

describe("eval scoring", () => {
  it("every hand label is a verbatim part of its notice", () => {
    for (const c of EVAL_CASES) expect(() => labelSpans(c.notice, c.labels)).not.toThrow();
  });
  it("full checklist has recall 1; the flawed sample loses the fee and exemption", () => {
    const labels = EVAL_CASES.find((c) => c.id === "riverbend-registration")!.labels;
    expect(scorePlan(CLEAN_NOTICE, labels, verifyProposal(CLEAN_NOTICE, GOOD_PROPOSAL)).recall).toBe(1);
    const flawed = scorePlan(CLEAN_NOTICE, labels, verifyProposal(CLEAN_NOTICE, OMITS_FEE_AND_EXEMPTION_PROPOSAL));
    expect(flawed.covered).toBeLessThan(labels.length);
  });
});
