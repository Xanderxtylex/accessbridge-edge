import { describe, expect, it } from "vitest";
import { analyseNotice, describeForLog } from "@/workflow/analyse";
import { InferenceError, type InferenceProvider } from "@/ai/types";
import { sampleProvider } from "@/ai/sample";
import * as F from "@/fixtures/notices";

const opts = { signal: new AbortController().signal, preference: "prefer_on_device" as const };
const fake = (raw: string, origin: "on_device" | "in_cloud" = "in_cloud"): InferenceProvider => ({
  id: "firebase-hybrid",
  analyse: async () => ({ rawText: raw, origin, latencyMs: 12 }),
});
const failing = (e: unknown): InferenceProvider => ({ id: "firebase-hybrid", analyse: async () => { throw e; } });

describe("analyseNotice — end to end", () => {
  it("golden path: notice → proposal → verified plan, carrying the REAL origin", async () => {
    const r = await analyseNotice(F.CLEAN_NOTICE, fake(JSON.stringify(F.GOOD_PROPOSAL), "on_device"), opts);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.origin).toBe("on_device");
      expect(r.plan.status).toBe("checked");
      expect(r.plan.tasks).toHaveLength(7);
    }
  });

  it("sample provider is labelled 'sample' and still goes through the verifier", async () => {
    const r = await analyseNotice(F.CLEAN_NOTICE, sampleProvider, opts);
    expect(r.ok && r.origin).toBe("sample");
  });

  it("rejects invalid input before calling any provider", async () => {
    let called = false;
    const spy: InferenceProvider = { id: "firebase-hybrid", analyse: async () => { called = true; throw new Error("no"); } };
    const r = await analyseNotice("short", spy, opts);
    expect(r.ok).toBe(false);
    expect(called).toBe(false);
  });

  it.each([
    ["truncated output", F.RAW_TRUNCATED, "TRUNCATED"],
    ["invalid JSON", F.RAW_INVALID, "INVALID_JSON"],
    ["wrong shape", F.RAW_WRONG_SHAPE, "SCHEMA_MISMATCH"],
    ["prose", F.RAW_PROSE, "NO_JSON"],
  ])("handles %s without showing a checklist", async (_n, raw, code) => {
    const r = await analyseNotice(F.CLEAN_NOTICE, fake(raw), opts);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.stage).toBe("parse");
      expect(r.code).toBe(code);
    }
  });

  it.each(["TIMEOUT", "OFFLINE", "APP_CHECK_REJECTED", "QUOTA", "NOT_CONFIGURED", "CANCELLED"] as const)(
    "surfaces provider failure %s as a plain message",
    async (code) => {
      const r = await analyseNotice(F.CLEAN_NOTICE, failing(new InferenceError(code, `msg-${code}`)), opts);
      expect(r).toMatchObject({ ok: false, stage: "inference", code, message: `msg-${code}` });
    },
  );

  it("does not leak raw error text from unknown exceptions", async () => {
    const r = await analyseNotice(F.CLEAN_NOTICE, failing(new Error("secret apiKey=AIza123 leaked")), opts);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).not.toMatch(/AIza|secret/);
  });

  it("log descriptions never contain notice text", async () => {
    const r = await analyseNotice(F.CLEAN_NOTICE, fake(JSON.stringify(F.GOOD_PROPOSAL)), opts);
    const logged = JSON.stringify(describeForLog(r));
    expect(logged).not.toMatch(/Riverbend|₦25,000/);
  });

  it("injection in the notice cannot produce an accepted step (full pipeline)", async () => {
    const r = await analyseNotice(F.ADVERSARIAL_NOTICE, fake(JSON.stringify(F.INJECTED_PROPOSAL)), opts);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.plan.status).toBe("needs_review");
      expect(r.plan.tasks.find((t) => t.id === "i1")!.evidence.status).toBe("unsupported");
    }
  });
});
