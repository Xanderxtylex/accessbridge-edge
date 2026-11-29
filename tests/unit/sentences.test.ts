import { describe, expect, it } from "vitest";
import type { AnalyseOptions, InferenceProvider } from "@/ai/types";
import { InferenceError } from "@/ai/types";
import { candidateSentences, noticeTitle, parseSentenceAnswer, tasksFromSentence } from "@/core/sentences";
import { verifyProposal } from "@/core/verify";
import { EVAL_CASES } from "@/fixtures/eval";
import { analyseBySentence, continueBySentence } from "@/workflow/analyse";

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
    expect(parseSentenceAnswer('{"isStep":true,"actions":[{"action":"Pay","condition":null}]}').ok).toBe(true);
    expect(parseSentenceAnswer('```json\n{"isStep":false,"actions":[]}\n```').ok).toBe(true);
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
    const t = tasksFromSentence(pay, { isStep: true, actions: [{ action: "Pay the registration fee of ₦25,000 at the bursary", condition: "" }] })[0];
    expect(t.quote).toBe(pay.text);
    expect(t.amounts).toEqual([{ text: "₦25,000" }]);
    expect(t.kind).toBe("payment");
    expect(t.mandatory).toBe(true);
    expect(t.condition).toBeNull();
    const plan = verifyProposal(notice, { tasks: [t], unknowns: [] });
    expect(plan.tasks[0].evidence.status).toBe("supported");
  });

  it("the verifier still catches an action that invents a value", () => {
    const t = tasksFromSentence(pay, { isStep: true, actions: [{ action: "Pay ₦99,000 at the bursary", condition: "" }] })[0];
    const plan = verifyProposal(notice, { tasks: [t], unknowns: [] });
    expect(plan.tasks[0].evidence.status).not.toBe("supported");
  });

  it("multi-action: up to 3 steps from one sentence, same quote, values split by what each action mentions", () => {
    const n = "NORTHGATE COLLEGE BURSARY\nStudents must pay the clearance fee of $40 at the bursary and print the payment receipt.";
    const [c] = candidateSentences(n);
    const ts = tasksFromSentence(c, {
      isStep: true,
      actions: [
        { action: "Pay the clearance fee of $40 at the bursary", condition: "" },
        { action: "Print the payment receipt", condition: "" },
        { action: "Keep the receipt", condition: "" },
        { action: "A fourth action is dropped", condition: "" },
      ],
    });
    expect(ts.map((t) => t.id)).toEqual(["s1", "s2", "s3"]);
    expect(ts.every((t) => t.quote === c.text)).toBe(true);
    expect(ts[0].amounts).toEqual([{ text: "$40" }]);
    expect(ts[1].amounts).toEqual([]);
    const plan = verifyProposal(n, { tasks: ts.slice(0, 2), unknowns: [] });
    expect(plan.tasks.map((t) => t.evidence.status)).toEqual(["supported", "supported"]);
  });

  it("multi-action: a value no action mentions goes to every action", () => {
    const n = "Students must pay the fee of $40 and print the receipt by 3 December 2026.";
    const [c] = candidateSentences(n);
    const ts = tasksFromSentence(c, { isStep: true, actions: [{ action: "Pay the fee of $40", condition: "" }, { action: "Print the receipt", condition: "" }] });
    expect(ts[0].dates).toEqual([{ text: "3 December 2026" }]);
    expect(ts[1].dates).toEqual([{ text: "3 December 2026" }]);
    expect(ts[1].amounts).toEqual([]);
  });

  it("no step when the model says no or gives no action", () => {
    expect(tasksFromSentence(pay, { isStep: false, actions: [{ action: "", condition: "" }] })).toEqual([]);
    expect(tasksFromSentence(pay, { isStep: true, actions: [{ action: "", condition: "" }] })).toEqual([]);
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
          ? '{"isStep":false,"actions":[]}'
          : s.includes("Examinations")
            ? new InferenceError("TIMEOUT", "The analysis took too long and was stopped.")
            : JSON.stringify({ isStep: true, actions: [{ action: `Do this: ${s.slice(0, 60)}`, condition: "" }] }),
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

describe("progressive results, cancel and watchdog", () => {
  const notice = EVAL_CASES[0].notice;
  const step = (s: string) => JSON.stringify({ isStep: true, actions: [{ action: `Do this: ${s.slice(0, 50)}`, condition: "" }] });

  it("reports the verified steps so far after each sentence", async () => {
    const partials: number[] = [];
    const provider: InferenceProvider = {
      id: "firebase-hybrid",
      analyse: async () => ({ rawText: "{}", origin: "on_device", latencyMs: 0 }),
      analyseSentence: async (s) => ({ rawText: step(s), origin: "on_device", latencyMs: 1 }),
    };
    const r = await analyseBySentence(notice, provider, { ...opts(), onPartial: (p) => partials.push(p.plan.tasks.length) });
    expect(r.ok).toBe(true);
    expect(partials.length).toBeGreaterThan(3);
    expect(partials).toEqual([...partials].sort((a, b) => a - b));
    expect(partials[0]).toBe(1);
  });

  it("cancel keeps the finished steps", async () => {
    const ctrl = new AbortController();
    let n = 0;
    const provider: InferenceProvider = {
      id: "firebase-hybrid",
      analyse: async () => ({ rawText: "{}", origin: "on_device", latencyMs: 0 }),
      analyseSentence: async (s, _t, o) => {
        if (++n === 3) ctrl.abort();
        if (o.signal.aborted) throw new InferenceError("CANCELLED", "The analysis was cancelled.");
        return { rawText: step(s), origin: "on_device", latencyMs: 1 };
      },
    };
    const r = await analyseBySentence(notice, provider, { signal: ctrl.signal, preference: "prefer_on_device" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.cancelled).toBe(true);
    expect(r.plan.tasks.length).toBe(2);
  });

  const stallingProvider = (stallAt: number[], resets: { n: number }): InferenceProvider => {
    let n = 0;
    return {
      id: "firebase-hybrid",
      analyse: async () => ({ rawText: "{}", origin: "on_device", latencyMs: 0 }),
      analyseSentence: (s, _t, o) => {
        const call = ++n;
        if (!stallAt.includes(call)) return Promise.resolve({ rawText: step(s), origin: "on_device" as const, latencyMs: 1 });
        // Never answers; only the abort signal ends it (like a stalled on-device session).
        return new Promise((_res, rej) => o.signal.addEventListener("abort", () => rej(new InferenceError("CANCELLED", "stopped")), { once: true }));
      },
      reset: () => void resets.n++,
    };
  };

  it("watchdog: one stall -> session reset and retry, then continues", async () => {
    const resets = { n: 0 };
    const r = await analyseBySentence(notice, stallingProvider([2], resets), { ...opts(), sentenceTimeoutMs: 30 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(resets.n).toBe(1);
    expect(r.stalled).toBeUndefined();
    expect(r.plan.tasks.length).toBe(candidateSentences(notice).length);
  });

  it("watchdog: stalls again -> stops with the finished steps and the remaining sentences, never hangs", async () => {
    const resets = { n: 0 };
    const r = await analyseBySentence(notice, stallingProvider([3, 4], resets), { ...opts(), sentenceTimeoutMs: 30 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(resets.n).toBe(1);
    expect(r.stalled).toBeDefined();
    expect(r.plan.tasks.length).toBe(2);
    expect(r.stalled!.remaining.length).toBe(candidateSentences(notice).length - 2); // includes the stalled sentence
  });

  it("continue after a stall: the remaining sentences go to the given provider and merge", async () => {
    const resets = { n: 0 };
    const first = await analyseBySentence(notice, stallingProvider([3, 4], resets), { ...opts(), sentenceTimeoutMs: 30 });
    if (!first.ok) throw new Error("expected ok");
    const cloud: InferenceProvider = {
      id: "firebase-hybrid",
      analyse: async () => ({ rawText: "{}", origin: "in_cloud", latencyMs: 0 }),
      analyseSentence: async (s) => ({ rawText: step(s), origin: "in_cloud", latencyMs: 1 }),
    };
    const r = await continueBySentence(first, cloud, opts());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.stalled).toBeUndefined();
    expect(r.plan.tasks.length).toBe(candidateSentences(notice).length);
    expect(r.origin).toBe("mixed");
  });
});

describe("tighter candidate selection", () => {
  it("skips headers, titles, greetings, sign-offs and name lines; keeps headings with values or actions", () => {
    const n = [
      "NOTICE",
      "2026/2027 Hostel Accommodation: Application and Allocation",
      "Dear students,",
      "All students must submit the form by 3 December 2026.",
      "PAY ₦5,000 BEFORE FRIDAY",
      "Deadline: 5 December",
      "Signed: Registrar",
      "Yours faithfully,",
      "Anamika Iyer, HEAD GIRL",
      "Dr. J. Okafor, Registrar",
      "Date: 24/04/2022",
    ].join("\n");
    expect(candidateSentences(n).map((c) => c.text)).toEqual([
      "All students must submit the form by 3 December 2026.",
      "PAY ₦5,000 BEFORE FRIDAY",
      "Deadline: 5 December",
    ]);
  });
});

describe("batching experiment (3 sentences per prompt)", () => {
  it("maps numbered answers back to their sentences; a missing answer is a failed sentence, never a silent drop", async () => {
    const notice = EVAL_CASES[0].notice;
    const prompts: number[] = [];
    const provider: InferenceProvider = {
      id: "firebase-hybrid",
      analyse: async () => ({ rawText: "{}", origin: "on_device", latencyMs: 0 }),
      analyseBatch: async (sentences) => {
        prompts.push(sentences.length);
        // Answers every sentence except n=2 of the first batch.
        const results = sentences
          .map((s, i) => ({ n: i + 1, isStep: true, actions: [{ action: `Do this: ${s.slice(0, 40)}`, condition: "" }] }))
          .filter((r) => !(prompts.length === 1 && r.n === 2));
        return { rawText: JSON.stringify({ results }), origin: "on_device", latencyMs: 30 };
      },
    };
    const total = candidateSentences(notice).length;
    const r = await analyseBySentence(notice, provider, { ...opts(), batchSize: 3 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(prompts.reduce((a, b) => a + b, 0)).toBe(total);
    expect(prompts.length).toBe(Math.ceil(total / 3));
    expect(r.plan.tasks.length).toBe(total - 1);
    expect(r.unturned!.filter((u) => u.reason === "failed")).toHaveLength(1);
  });
});
