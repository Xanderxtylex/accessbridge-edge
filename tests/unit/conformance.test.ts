/**
 * Shared conformance contract (fixtures/conformance/*.json). Every platform's verifier must
 * produce these outcomes from these inputs. Fixtures are synthetic and labelled as such.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ProposalSchema } from "@/core/schema";
import { verifyProposal } from "@/core/verify";

interface Fixture {
  id: string;
  synthetic: string;
  description: string;
  notice: string;
  proposal: unknown;
  expected: {
    planStatus: string;
    tasks: { id: string; status: string; sourceLocated: boolean; quoteSupport: string; condition: string | null; issueCodes: string[]; messagesContain?: string[] }[];
    followUpsFromModel: number;
    otherQuestions: number;
  };
}

const dir = path.resolve(import.meta.dirname, "../../fixtures/conformance");
const fixtures: Fixture[] = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8")));

describe("conformance fixtures", () => {
  it("exist and are labelled synthetic", () => {
    expect(fixtures.length).toBeGreaterThan(0);
    for (const f of fixtures) expect(f.synthetic).toMatch(/^SYNTHETIC/);
  });
  for (const f of fixtures) {
    it(`${f.id}: ${f.description.slice(0, 60)}…`, () => {
      const plan = verifyProposal(f.notice, ProposalSchema.parse(f.proposal));
      expect(plan.status).toBe(f.expected.planStatus);
      for (const e of f.expected.tasks) {
        const t = plan.tasks.find((x) => x.id === e.id)!;
        expect(t.evidence.status).toBe(e.status);
        expect(t.tiers.sourceLocated).toBe(e.sourceLocated);
        expect(t.tiers.quoteSupport).toBe(e.quoteSupport);
        expect(t.condition).toBe(e.condition);
        expect(t.evidence.issues.map((i) => i.code).sort()).toEqual([...e.issueCodes].sort());
        for (const m of e.messagesContain ?? []) expect(t.evidence.issues.map((i) => i.message)).toContain(m);
      }
      expect(plan.followUps.filter((q) => q.source === "model")).toHaveLength(f.expected.followUpsFromModel);
      expect(plan.otherQuestions).toHaveLength(f.expected.otherQuestions);
    });
  }
});
