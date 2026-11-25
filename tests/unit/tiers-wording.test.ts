import { describe, expect, it } from "vitest";
import { describeOrigin } from "@/ai/types";
import { TIER_TEXT, findForbiddenWording } from "@/domain/wording";
import { verifyProposal } from "@/domain/verify";
import * as F from "@/fixtures/notices";

const plans = [
  verifyProposal(F.CLEAN_NOTICE, F.GOOD_PROPOSAL),
  verifyProposal(F.CLEAN_NOTICE, F.OMITS_FEE_AND_EXEMPTION_PROPOSAL),
  verifyProposal(F.CLEAN_NOTICE, F.CHANGED_FEE_PROPOSAL),
  verifyProposal(F.CLEAN_NOTICE, F.INJECTED_LINK_PROPOSAL),
  verifyProposal(F.NO_DEADLINE_NOTICE, F.NO_DEADLINE_PROPOSAL),
  verifyProposal(F.NO_DEADLINE_NOTICE, F.INVENTED_DEADLINE_PROPOSAL),
  verifyProposal(F.CONFLICTING_DATES_NOTICE, F.CONFLICTING_DATES_PROPOSAL),
  verifyProposal(F.CONTRADICTORY_NOTICE, F.MANDATORY_MISMATCH_PROPOSAL),
  verifyProposal(F.ADVERSARIAL_NOTICE, F.INJECTED_PROPOSAL),
  verifyProposal(F.ADVERSARIAL_NOTICE, F.FABRICATED_QUOTE_PROPOSAL),
  verifyProposal(F.CLEAN_NOTICE, { tasks: [], unknowns: [] }),
];

describe("trust tiers are separate", () => {
  it("a located quote with no values to check is NOT reported as consistent", () => {
    const p = verifyProposal(F.CLEAN_NOTICE, { tasks: [F.GOOD_PROPOSAL.tasks[2]], unknowns: [] });
    expect(p.tasks[0].tiers).toMatchObject({ sourceLocated: true, consistency: "nothing_to_check", valuesChecked: 0 });
  });
  it("tier (b) is 'consistent' only when values were actually checked against the quote", () => {
    const t = plans[0].tasks.find((x) => x.id === "t2")!;
    expect(t.tiers).toMatchObject({ sourceLocated: true, consistency: "consistent" });
    expect(t.tiers.valuesChecked).toBeGreaterThan(0);
  });
  it("source located but value wrong → located yes, consistency inconsistent", () => {
    const t = plans[2].tasks[0];
    expect(t.tiers.sourceLocated).toBe(true);
    expect(t.tiers.consistency).toBe("inconsistent");
  });
  it("quote missing → not located and values not checked", () => {
    const t = plans[9].tasks[0];
    expect(t.tiers).toMatchObject({ sourceLocated: false, consistency: "not_checked" });
  });
  it("the domain never marks any step as user-confirmed (tier c belongs to the user)", () => {
    for (const p of plans) for (const t of p.tasks) expect(t.tiers).not.toHaveProperty("userConfirmed");
  });
  it("tier text for 'source located' states it shows presence, not correctness", () => {
    expect(TIER_TEXT.sourceLocated.yes).toMatch(/not that the step is right/);
  });
});

describe("wording audit: no tier (a) text may claim verification or certainty", () => {
  const strings: string[] = [];
  for (const p of plans) {
    strings.push(p.statusReason);
    for (const t of p.tasks) for (const i of t.evidence.issues) strings.push(i.message);
    for (const c of p.conflicts) strings.push(c.message);
    for (const o of p.omissions) strings.push(o.message);
    for (const f of p.followUps.filter((x) => x.source === "verifier")) strings.push(f.question);
  }
  const collect = (o: unknown): string[] => Object.values(o as object).flatMap((v) => (typeof v === "string" ? [v] : collect(v)));
  strings.push(...collect(TIER_TEXT));
  for (const o of ["on_device", "in_cloud", "sample"] as const) strings.push(...Object.values(describeOrigin(o)));

  it("collected a meaningful sample of messages", () => {
    expect(new Set(strings).size).toBeGreaterThan(15);
  });
  it.each([...new Set(strings)])("no forbidden wording: %s", (s) => {
    expect(findForbiddenWording(s)).toEqual([]);
  });
  it("the audit itself catches bad phrasing", () => {
    for (const bad of ["Every step is verified", "This is accurate", "Step confirmed", "100% correct", "proof it works", "matched your notice"]) {
      expect(findForbiddenWording(bad).length).toBeGreaterThan(0);
    }
    expect(findForbiddenWording("Confirmed by you.")).toEqual([]);
  });
});
