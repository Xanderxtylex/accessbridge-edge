import { describe, expect, it } from "vitest";
import type { AnalyseOptions, InferenceProvider } from "@/ai/types";
import { InferenceError } from "@/ai/types";
import { candidateSentences, noticeTitle, parseSentenceAnswer, taskFromSentence } from "@/core/sentences";
import { verifyProposal } from "@/core/verify";
import { EVAL_CASES } from "@/fixtures/eval";
import { analyseBySentence } from "@/workflow/analyse";

const opts = (): AnalyseOptions => ({ signal: new AbortController().signal, preference: "prefer_on_device" });

describe("candidateSentences", () => {
  for (const c of EVAL_CASES)
    it(`${c.id}: every hand label lies inside a candidate sentence (recall ceiling 100%)`, () => {
      const cands = candidateSentences(c.notice);
      for (const l of c.labels) {
        const i = c.notice.indexOf(l);
        expect(cands.some((s) => s.start <= i && i + l.length <= s.end), l).toBe(true);
      }
    });

  it("offsets point into the original notice", () => {
    const n = EVAL_CASES[0].notice;
    for (const s of candidateSentences(n)) expect(n.slice(s.start, s.end)).toBe(s.text);
  });

  it("skips headings and sentences with no cue", () => {
    const cands = candidateSentences("RIVERBEND UNIVERSITY\nThe weather was pleasant this week.\nYou must pay ₦500.");
    expect(cands.map((c) => c.text)).toEqual(["You must pay ₦500."]);
  });

  it("title is the heading before the first candidate", () => {
    const n = EVAL_CASES[0].notice;
    expect(noticeTitle(n, candidateSentences(n))).toMatch(/^RIVERBEND UNIVERSITY/);
  });
});

describe("parseSentenceAnswer", () => {
  it("accepts null or empty condition", () => {
    expect(parseSentenceAnswer('{"isStep":true,"action":"Pay","condition":null}').ok).toBe(true);
    expect(parseSentenceAnswer('```json\n{"isStep":false,"action":"","condition":""}\n```').ok).toBe(true);
  });
  it("fails closed", () => {
    expect(parseSentenceAnswer("yes").ok).toBe(false);
    expect(parseSentenceAnswer('{"isStep":"maybe"}').ok).toBe(false);
  });
});

describe("taskFromSentence", () => {
  const notice = EVAL_CASES[0].notice;
  const cands = candidateSentences(notice);
  const pay = cands.find((c) => c.text.includes("₦25,000"))!;

  it("quote is the sentence; values come from the sentence, not the model", () => {
    const t = taskFromSentence(pay, { isStep: true, action: "Pay the registration fee of ₦25,000 at the bursary", condition: "" })!;
    expect(t.quote).toBe(pay.text);
    expect(t.amounts).toEqual([{ text: "₦25,000" }]);
    expect(t.kind).toBe("payment");
    expect(t.mandatory).toBe(true);
    expect(t.condition).toBeNull();
    const plan = verifyProposal(notice, { tasks: [t], unknowns: [] });
    expect(plan.tasks[0].evidence.status).toBe("supported");
  });

  it("the verifier still catches an action that invents a value", () => {
    const t = taskFromSentence(pay, { isStep: true, action: "Pay ₦99,000 at the bursary", condition: "" })!;
    const plan = verifyProposal(notice, { tasks: [t], unknowns: [] });
    expect(plan.tasks[0].evidence.status).not.toBe("supported");
  });

  it("no step when the model says no or gives no action", () => {
    expect(taskFromSentence(pay, { isStep: false, action: "", condition: "" })).toBeNull();
    expect(taskFromSentence(pay, { isStep: true, action: "", condition: "" })).toBeNull();
  });
});

describe("analyseBySentence", () => {
  const notice = EVAL_CASES[0].notice;

  const fake = (answer: (s: string) => string | Error): InferenceProvider => ({
    id: "firebase-hybrid",
    analyse: async () => {
      throw new Error("not used");
    },
    analyseSentence: async (s) => {
      const a = answer(s);
      if (a instanceof Error) throw a;
      return { rawText: a, origin: "on_device", latencyMs: 5 };
    },
  });

  it("merges in source order, verifies, and lists every sentence that produced no step", async () => {
    const r = await analyseBySentence(
      notice,
      fake((s) =>
        s.includes("email")
          ? '{"isStep":false,"action":"","condition":""}'
          : s.includes("Examinations")
            ? new InferenceError("TIMEOUT", "The analysis took too long and was stopped.")
            : JSON.stringify({ isStep: true, action: `Do this: ${s.slice(0, 60)}`, condition: "" }),
      ),
      opts(),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.method).toBe("sentence");
    const starts = r.plan.tasks.map((t) => t.evidence.span!.start);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    expect(r.plan.tasks.every((t) => t.origin === "on_device")).toBe(true);
    const reasons = r.unturned!.map((u) => [u.reason, u.sentence.slice(0, 20)]);
    expect(reasons).toContainEqual(["not_a_step", "For help, email regi"]);
    expect(reasons).toContainEqual(["failed", "Students with outsta"]);
  });

  it("a stop error ends the run instead of a silent partial plan", async () => {
    const r = await analyseBySentence(notice, fake(() => new InferenceError("OFFLINE", "offline")), opts());
    expect(r.ok).toBe(false);
  });
});
