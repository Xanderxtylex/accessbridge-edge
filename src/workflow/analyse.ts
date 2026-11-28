import { parseModelOutput } from "@/ai/parse";
import { type AnalyseOptions, InferenceError, type InferenceProvider } from "@/ai/types";
import {
  type Chunk,
  type ChunkRun,
  type OriginCounts,
  chunkNotice,
  countOrigins,
  gapChunks,
  mergeRuns,
  overallOrigin,
} from "@/core/chunk";
import { validateNotice } from "@/core/notice";
import type { Origin } from "@/core/origin";
import type { VerifiedPlan } from "@/core/schema";
import { verifyProposal } from "@/core/verify";

export type AnalysisStage = "input" | "inference" | "parse";

export interface AnalysisOk {
  ok: true;
  notice: string;
  plan: VerifiedPlan;
  /** Single origin, or "mixed" when accepted steps came from more than one place. Always from the runtime. */
  origin: Origin | "mixed";
  originCounts: OriginCounts;
  latencyMs: number;
  chunks: Chunk[];
  runs: ChunkRun[];
}

export type AnalysisResult =
  | AnalysisOk
  | { ok: false; stage: AnalysisStage; code: string; message: string; diagnostic?: string };

const STOP_CODES = ["CANCELLED", "OFFLINE", "NETWORK", "APP_CHECK_REJECTED", "NOT_CONFIGURED", "APP_CHECK_MISSING"];

async function runChunk(chunk: Chunk, total: number, provider: InferenceProvider, options: AnalyseOptions): Promise<ChunkRun> {
  try {
    const outcome = await provider.analyse(chunk.text, { ...options, part: total > 1 ? { index: chunk.index + 1, total } : undefined });
    const parsed = parseModelOutput(outcome.rawText);
    if (!parsed.ok)
      return { chunk, origin: outcome.origin, latencyMs: outcome.latencyMs, proposal: null, error: { code: parsed.code, message: parsed.message } };
    return { chunk, origin: outcome.origin, latencyMs: outcome.latencyMs, proposal: parsed.proposal };
  } catch (e) {
    const err =
      e instanceof InferenceError
        ? { code: e.code, message: e.userMessage, diagnostic: e.diagnostic }
        : { code: "PROVIDER_ERROR", message: "The analysis could not be completed. No checklist was produced." };
    return { chunk, origin: null, latencyMs: 0, proposal: null, error: err };
  }
}

/** Merge every run, verify the merged plan against the FULL notice, and attach each step's runtime origin. */
export function finalize(notice: string, chunks: Chunk[], runs: ChunkRun[]): AnalysisOk {
  const { proposal, originById } = mergeRuns(runs);
  const plan = verifyProposal(notice, proposal);
  for (const t of plan.tasks) t.origin = originById[t.id] ?? null;
  const accepted = plan.tasks.filter((t) => t.evidence.status !== "unsupported" && t.origin).map((t) => t.origin!);
  const ranOrigins = runs.filter((r) => r.origin).map((r) => r.origin!);
  const fallback = ranOrigins[0] ?? "in_cloud";
  return {
    ok: true,
    notice,
    plan,
    origin: accepted.length > 0 ? overallOrigin(countOrigins(accepted), fallback) : overallOrigin(countOrigins(ranOrigins), fallback),
    originCounts: countOrigins(accepted),
    latencyMs: runs.reduce((s, r) => s + r.latencyMs, 0),
    chunks,
    runs,
  };
}

/**
 * notice → validate → AI proposal(s) → schema check → deterministic verification of the merged plan.
 * With `chunkCap`, the notice is split into sentence-aligned chunks processed one after another (on-device path).
 * Never throws; every failure becomes a plain-language result.
 */
export async function analyseNotice(
  rawNotice: string,
  provider: InferenceProvider,
  options: AnalyseOptions,
  chunkCap?: number,
): Promise<AnalysisResult> {
  const v = validateNotice(rawNotice);
  if (!v.ok) return { ok: false, stage: "input", code: v.code, message: v.message };

  const chunks = chunkCap ? chunkNotice(v.text, chunkCap) : [{ index: 0, start: 0, end: v.text.length, text: v.text }];
  const runs: ChunkRun[] = [];
  for (const c of chunks) {
    if (options.signal.aborted) break;
    const run = await runChunk(c, chunks.length, provider, options);
    runs.push(run);
    options.onChunk?.(runs.length, chunks.length);
    // Cancellation and connectivity/configuration failures end the analysis instead of yielding a silent partial plan.
    if (run.error && STOP_CODES.includes(run.error.code)) {
      return { ok: false, stage: "inference", code: run.error.code, message: run.error.message, diagnostic: run.error.diagnostic };
    }
  }
  if (options.signal.aborted) return { ok: false, stage: "inference", code: "CANCELLED", message: "The analysis was cancelled." };

  if (runs.every((r) => !r.proposal)) {
    const first = runs[0];
    return {
      ok: false,
      stage: first.origin ? "parse" : "inference",
      code: first.error!.code,
      message: first.error!.message,
      diagnostic: first.error!.diagnostic,
    };
  }
  return finalize(v.text, chunks, runs);
}

/** Send ONLY the chunks tied to gaps to `provider`, merge with the earlier runs and re-verify the whole plan. */
export async function recheckGaps(prev: AnalysisOk, provider: InferenceProvider, options: AnalyseOptions): Promise<AnalysisResult> {
  const gaps = gapChunks(prev.chunks, prev.runs, prev.plan);
  if (gaps.length === 0) return prev;
  const extra: ChunkRun[] = [];
  for (const c of gaps) {
    if (options.signal.aborted) return { ok: false, stage: "inference", code: "CANCELLED", message: "The re-check was cancelled." };
    const run = await runChunk(c, prev.chunks.length, provider, options);
    extra.push(run);
    if (run.error && STOP_CODES.includes(run.error.code))
      return { ok: false, stage: "inference", code: run.error.code, message: run.error.message, diagnostic: run.error.diagnostic };
  }
  if (extra.every((r) => !r.proposal))
    return { ok: false, stage: "inference", code: extra[0].error!.code, message: extra[0].error!.message };
  // Earlier successful runs are kept; earlier failed runs are superseded by the new ones.
  return finalize(prev.notice, prev.chunks, [...prev.runs.filter((r) => r.proposal), ...extra]);
}

/** What a gap re-check would send, for the pre-send disclosure. */
export function gapSummary(r: AnalysisOk): { chunks: number; characters: number } {
  const gaps = gapChunks(r.chunks, r.runs, r.plan);
  return { chunks: gaps.length, characters: gaps.reduce((s, c) => s + c.text.length, 0) };
}

/** Privacy-preserving diagnostic event: metadata only, never notice text. */
export function describeForLog(r: AnalysisResult): Record<string, unknown> {
  return r.ok
    ? {
        ok: true,
        origin: r.origin,
        originCounts: r.originCounts,
        latencyMs: r.latencyMs,
        chunks: r.chunks.length,
        failedChunks: r.runs.filter((x) => x.error).length,
        status: r.plan.status,
        counts: r.plan.counts,
        policy: r.plan.policyVersion,
      }
    : { ok: false, stage: r.stage, code: r.code };
}
