import { parseModelOutput } from "@/ai/parse";
import {
  type AnalyseOptions,
  InferenceError,
  type InferenceOrigin,
  type InferenceProvider,
} from "@/ai/types";
import { validateNotice } from "@/domain/notice";
import type { VerifiedPlan } from "@/domain/schema";
import { verifyProposal } from "@/domain/verify";

export type AnalysisStage = "input" | "inference" | "parse";

export type AnalysisResult =
  | {
      ok: true;
      notice: string;
      plan: VerifiedPlan;
      origin: InferenceOrigin;
      latencyMs: number;
    }
  | { ok: false; stage: AnalysisStage; code: string; message: string; diagnostic?: string };

/**
 * notice → validate → AI proposal → schema check → deterministic verification.
 * Never throws; every failure becomes a plain-language result.
 */
export async function analyseNotice(
  rawNotice: string,
  provider: InferenceProvider,
  options: AnalyseOptions,
): Promise<AnalysisResult> {
  const v = validateNotice(rawNotice);
  if (!v.ok) return { ok: false, stage: "input", code: v.code, message: v.message };

  let outcome;
  try {
    outcome = await provider.analyse(v.text, options);
  } catch (e) {
    if (e instanceof InferenceError)
      return { ok: false, stage: "inference", code: e.code, message: e.userMessage, diagnostic: e.diagnostic };
    return { ok: false, stage: "inference", code: "PROVIDER_ERROR", message: "The analysis could not be completed. No checklist was produced." };
  }

  const parsed = parseModelOutput(outcome.rawText);
  if (!parsed.ok) return { ok: false, stage: "parse", code: parsed.code, message: parsed.message };

  const plan = verifyProposal(v.text, parsed.proposal);
  return { ok: true, notice: v.text, plan, origin: outcome.origin, latencyMs: outcome.latencyMs };
}

/** Privacy-preserving diagnostic event: metadata only, never notice text. */
export function describeForLog(r: AnalysisResult): Record<string, unknown> {
  return r.ok
    ? { ok: true, origin: r.origin, latencyMs: r.latencyMs, status: r.plan.status, counts: r.plan.counts, policy: r.plan.policyVersion }
    : { ok: false, stage: r.stage, code: r.code };
}
