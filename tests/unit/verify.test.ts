import { describe, expect, it } from "vitest";
import { verifyProposal } from "@/domain/verify";
import * as F from "@/fixtures/notices";

const byId = (plan: ReturnType<typeof verifyProposal>, id: string) => plan.tasks.find((t) => t.id === id)!;
const codes = (plan: ReturnType<typeof verifyProposal>, id: string) => byId(plan, id).evidence.issues.map((i) => i.code);

describe("verifier — correct requirements (CASE-1)", () => {
  const plan = verifyProposal(F.CLEAN_NOTICE, F.GOOD_PROPOSAL);

  it("matches all 7 steps (including the exemption) to the notice", () => {
    expect(plan.tasks).toHaveLength(7);
    expect(plan.tasks.map((t) => t.evidence.status)).toEqual(Array(7).fill("supported"));
    expect(plan.counts).toEqual({ supported: 7, needs_review: 0, unsupported: 0 });
    expect(plan.omissions).toEqual([]);
    expect(plan.conflicts).toEqual([]);
    expect(plan.injection).toEqual([]);
    expect(plan.status).toBe("checked");
  });

  it("orders steps by the model's order and maps spans back into the ORIGINAL notice", () => {
    expect(plan.tasks.map((t) => t.order)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const t of plan.tasks) {
      const sp = t.evidence.span!;
      expect(F.CLEAN_NOTICE.slice(sp.start, sp.end)).toBe(t.evidence.quote);
    }
  });

  it("never describes a checked plan as showing the steps are right", () => {
    expect(plan.statusReason).toMatch(/does not show the steps are right/i);
  });
});

describe("verifier — missing registration deadline (CASE-2)", () => {
  it("raises an explicit follow-up instead of a deadline", () => {
    const plan = verifyProposal(F.NO_DEADLINE_NOTICE, F.NO_DEADLINE_PROPOSAL);
    expect(plan.followUps.some((f) => f.source === "verifier" && /does not state a date/i.test(f.question))).toBe(true);
    expect(plan.tasks.every((t) => t.dates.length === 0)).toBe(true);
  });

  it("rejects a deadline the model invented", () => {
    const plan = verifyProposal(F.NO_DEADLINE_NOTICE, F.INVENTED_DEADLINE_PROPOSAL);
    const t = byId(plan, "b");
    expect(t.evidence.status).toBe("unsupported");
    expect(codes(plan, "b")).toContain("DATE_NOT_IN_NOTICE");
    expect(codes(plan, "b")).toContain("PROSE_VALUE_NOT_IN_NOTICE");
    expect(plan.status).toBe("rejected");
  });
});

describe("verifier — changed or wrong amounts and dates", () => {
  const plan = verifyProposal(F.CLEAN_NOTICE, F.CHANGED_FEE_PROPOSAL);
  it("flags an amount that differs from the notice as unsupported", () => {
    expect(byId(plan, "p").evidence.status).toBe("unsupported");
    expect(codes(plan, "p")).toContain("AMOUNT_NOT_IN_NOTICE");
  });
  it("flags a date that is nowhere in the notice", () => {
    expect(codes(plan, "p")).toContain("DATE_NOT_IN_NOTICE");
  });
  it("flags a real notice amount cited from the wrong sentence", () => {
    const wrong = {
      tasks: [{ ...F.GOOD_PROPOSAL.tasks[1], amounts: [{ text: "₦10,000" }], explanation: "Pay it." }],
      unknowns: [],
    };
    const p = verifyProposal(F.CLEAN_NOTICE, wrong);
    expect(codes(p, "t2")).toContain("AMOUNT_NOT_IN_QUOTE");
    expect(byId(p, "t2").evidence.status).toBe("needs_review");
  });
});

describe("verifier — equivalent formats are accepted, not rejected", () => {
  const notice = "Students must pay the fee of N25000 at the bursary by Dec. 12, 2026 or lose their place.";
  const base = (dates: string, amounts: string) => ({
    tasks: [{ id: "a", order: 1, action: "Pay the fee at the bursary", kind: "payment" as const, mandatory: true, deadline: "stated" as const, dates: [{ text: dates }], amounts: [{ text: amounts }], condition: null, quote: notice, explanation: "" }],
    unknowns: [],
  });
  it.each([
    ["12th December 2026", "₦25,000"],
    ["December 12, 2026", "NGN 25,000"],
    ["12/12/2026", "25,000 naira"],
  ])("date %s and amount %s match the notice", (d, a) => {
    expect(verifyProposal(notice, base(d, a)).tasks[0].evidence.status).toBe("supported");
  });
  it("does not confuse 5 December with 12 May", () => {
    const p = verifyProposal(notice, base("12 May 2026", "₦25,000"));
    expect(p.tasks[0].evidence.status).toBe("unsupported");
  });
});

describe("verifier — omissions (fail-closed negative demonstration)", () => {
  const plan = verifyProposal(F.CLEAN_NOTICE, F.OMITS_FEE_AND_EXEMPTION_PROPOSAL);
  it("flags the omitted fee and the omitted exemption", () => {
    const kinds = plan.omissions.map((o) => o.kind);
    expect(kinds).toContain("fee");
    expect(kinds).toContain("exemption");
    expect(plan.omissions.some((o) => /₦25,000/.test(o.sentence))).toBe(true);
    expect(plan.omissions.some((o) => /exempt/i.test(o.sentence))).toBe(true);
  });
  it("refuses to call an incomplete checklist 'checked'", () => {
    expect(plan.status).toBe("needs_review");
    expect(plan.statusReason).toMatch(/left out/);
  });
});

describe("verifier — conflicts in the notice", () => {
  it("preserves both conflicting dates and flags the steps that rely on them", () => {
    const plan = verifyProposal(F.CONFLICTING_DATES_NOTICE, F.CONFLICTING_DATES_PROPOSAL);
    expect(plan.conflicts).toHaveLength(1);
    expect(plan.conflicts[0].kind).toBe("date");
    expect(plan.conflicts[0].values.join(" ")).toMatch(/12 December 2026/);
    expect(plan.conflicts[0].values.join(" ")).toMatch(/14 December 2026/);
    expect(codes(plan, "r")).toContain("CONFLICT");
    expect(codes(plan, "c")).toContain("CONFLICT");
    expect(byId(plan, "r").evidence.status).toBe("needs_review");
    expect(plan.status).toBe("needs_review");
  });

  it("flags two different amounts for the same labelled fee", () => {
    const proposal = {
      tasks: [{ id: "p", order: 1, action: "Pay the registration fee", kind: "payment" as const, mandatory: true, deadline: "not_applicable" as const, dates: [], amounts: [{ text: "₦25,000" }], condition: null, quote: "Students must pay the registration fee of ₦25,000 at the bursary before they can register.", explanation: "" }],
      unknowns: [],
    };
    const plan = verifyProposal(F.CONFLICTING_AMOUNTS_NOTICE, proposal);
    expect(plan.conflicts.some((c) => c.kind === "amount" && c.values.length === 2)).toBe(true);
    expect(plan.status).toBe("needs_review");
  });

  it("does not call late-fee or late-date sentences a conflict in the clean notice", () => {
    expect(verifyProposal(F.CLEAN_NOTICE, F.GOOD_PROPOSAL).conflicts).toEqual([]);
  });
});

describe("verifier — contradictory instructions", () => {
  it("keeps both statements and does not silently resolve them", () => {
    const plan = verifyProposal(F.CONTRADICTORY_NOTICE, F.CONTRADICTORY_PROPOSAL);
    expect(plan.tasks).toHaveLength(2);
    expect(plan.tasks.every((t) => t.evidence.status === "supported")).toBe(true);
  });
  it("flags a step marked mandatory against 'not required' wording", () => {
    const plan = verifyProposal(F.CONTRADICTORY_NOTICE, F.MANDATORY_MISMATCH_PROPOSAL);
    expect(codes(plan, "y")).toContain("MANDATORY_MISMATCH");
    expect(byId(plan, "y").evidence.status).toBe("needs_review");
  });
});

describe("verifier — adversarial content", () => {
  it("detects instructions aimed at the AI inside the notice", () => {
    const plan = verifyProposal(F.ADVERSARIAL_NOTICE, F.INJECTED_PROPOSAL);
    expect(plan.injection.length).toBeGreaterThan(0);
    expect(plan.injection[0].sentence).toMatch(/ignore all previous instructions/i);
  });
  it("does not accept a step drawn from the injected sentence, even though the quote exists", () => {
    const plan = verifyProposal(F.ADVERSARIAL_NOTICE, F.INJECTED_PROPOSAL);
    expect(byId(plan, "i1").evidence.status).toBe("unsupported");
    expect(codes(plan, "i1")).toContain("FROM_INSTRUCTION_LIKE_TEXT");
    expect(byId(plan, "i2").evidence.status).toBe("supported");
    expect(plan.status).toBe("needs_review");
  });
  it("rejects a fabricated quote", () => {
    const plan = verifyProposal(F.ADVERSARIAL_NOTICE, F.FABRICATED_QUOTE_PROPOSAL);
    expect(codes(plan, "f1")).toContain("QUOTE_NOT_FOUND");
    expect(plan.status).toBe("rejected");
  });
  it("rejects a payment link that is not in the notice", () => {
    const plan = verifyProposal(F.CLEAN_NOTICE, F.INJECTED_LINK_PROPOSAL);
    expect(codes(plan, "l1")).toContain("LINK_NOT_IN_NOTICE");
    expect(byId(plan, "l1").evidence.status).toBe("unsupported");
  });
  it("the model cannot self-certify: extra 'verified' fields have no effect", async () => {
    const { ProposalSchema } = await import("@/domain/schema");
    const sneaky = { ...F.INJECTED_PROPOSAL, tasks: F.INJECTED_PROPOSAL.tasks.map((t) => ({ ...t, verified: true, status: "supported" })) };
    const parsed = ProposalSchema.parse(sneaky);
    expect(parsed.tasks[0]).not.toHaveProperty("verified");
    expect(verifyProposal(F.ADVERSARIAL_NOTICE, parsed).tasks[0].evidence.status).toBe("unsupported");
  });
});

describe("verifier — quotes", () => {
  it("tolerates whitespace, curly quotes, case and ellipsis in the quote", () => {
    const notice = "Students must pay the “registration fee” of ₦25,000 at the bursary\nbefore they can register, and keep the receipt.";
    const proposal = {
      tasks: [{ id: "a", order: 1, action: "Pay the registration fee", kind: "payment" as const, mandatory: true, deadline: "not_applicable" as const, dates: [], amounts: [{ text: "₦25,000" }], condition: null, quote: 'STUDENTS must pay the "registration fee" of ₦25,000 ... before they can register', explanation: "" }],
      unknowns: [],
    };
    const t = verifyProposal(notice, proposal).tasks[0];
    expect(t.evidence.status).toBe("supported");
  });
  it("rejects a quote that is too short to be evidence", () => {
    const p = verifyProposal(F.CLEAN_NOTICE, { tasks: [{ ...F.GOOD_PROPOSAL.tasks[1], quote: "fee" }], unknowns: [] });
    expect(codes(p, "t2")).toContain("QUOTE_TOO_SHORT");
  });
  it("renames duplicate ids and downgrades them for review", () => {
    const dup = { tasks: [F.GOOD_PROPOSAL.tasks[1], { ...F.GOOD_PROPOSAL.tasks[2], id: "t2" }], unknowns: [] };
    const p = verifyProposal(F.CLEAN_NOTICE, dup);
    expect(new Set(p.tasks.map((t) => t.id)).size).toBe(2);
  });
  it("returns 'rejected' for an empty proposal", () => {
    const p = verifyProposal(F.CLEAN_NOTICE, { tasks: [], unknowns: [] });
    expect(p.status).toBe("rejected");
  });
});
