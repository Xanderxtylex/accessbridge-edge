import { parseModelOutput } from "@/ai/parse";
import { type AnalyseOptions, InferenceError, type InferenceProvider } from "@/ai/types";
import {
  type Chunk,
  type ChunkRun,
  type OriginCounts,
  chunkNotice,
  DEFAULT_CHUNK_CAP,
  countOrigins,
  gapChunks,
  mergeRuns,
  overallOrigin,
} from "@/core/chunk";
import { validateNotice } from "@/core/notice";
import { BATCH_SIZE } from "@/core/sentence-prompt";
import { type Candidate, candidateSentences, type DeviceMethod, noticeTitle, parseBatchAnswer, parseSentenceAnswer, tasksFromSentence } from "@/core/sentences";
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
  /** How the notice was split for the model. */
  method: DeviceMethod;
  /** Sentence mode only: candidate sentences that produced no accepted step, so omissions are never silent. */
  unturned?: Unturned[];
  /** Sentence mode: more sentences are still being checked (progressive result). */
  partial?: { done: number; total: number };
  /** The user cancelled; finished steps are kept. */
  cancelled?: boolean;
  /** The on-device model stopped answering twice; these sentences were not checked. The UI offers cloud or basic reading. */
  stalled?: { remaining: Candidate[]; message: string };
}

export interface Unturned {
  sentence: string;
  span: { start: number; end: number };
  reason: "not_a_step" | "failed" | "rejected";
  /** Plain-language reason. */
  message: string;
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
    return { chunk, origin: outcome.origin, model: outcome.detail, latencyMs: outcome.latencyMs, proposal: parsed.proposal };
  } catch (e) {
    const err =
      e instanceof InferenceError
        ? { code: e.code, message: e.userMessage, diagnostic: e.diagnostic }
        : { code: "PROVIDER_ERROR", message: "The analysis could not be completed. No checklist was produced." };
    return { chunk, origin: null, latencyMs: 0, proposal: null, error: err };
  }
}

/** Merge every run, verify the merged plan against the FULL notice, and attach each step's runtime origin. */
export function finalize(notice: string, chunks: Chunk[], runs: ChunkRun[], method: DeviceMethod = chunks.length > 1 ? "chunk" : "single"): AnalysisOk {
  const { proposal, originById, modelById } = mergeRuns(runs);
  const plan = verifyProposal(notice, proposal);
  for (const t of plan.tasks) {
    t.origin = originById[t.id] ?? null;
    t.model = modelById[t.id] ?? null;
  }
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
    method,
    unturned: method === "sentence" ? findUnturned(chunks, runs, plan) : undefined,
  };
}

const within = (s: { start: number; end: number }, c: { start: number; end: number }) => s.start < c.end && c.start < s.end;

/** Every candidate sentence with no accepted step over it, with the reason. Uses the LATEST run for each sentence. */
export function findUnturned(chunks: Chunk[], runs: ChunkRun[], plan: VerifiedPlan): Unturned[] {
  const out: Unturned[] = [];
  for (const c of chunks) {
    const accepted = plan.tasks.some((t) => t.evidence.status !== "unsupported" && t.evidence.span && within(t.evidence.span, c));
    if (accepted) continue;
    const run = [...runs].reverse().find((r) => r.chunk.index === c.index);
    const span = { start: c.start, end: c.end };
    if (!run || run.error)
      out.push({ sentence: c.text, span, reason: "failed", message: `This sentence could not be analysed${run?.error ? ` (${run.error.message})` : ""}.` });
    else if (run.proposal && run.proposal.tasks.length > 0)
      out.push({ sentence: c.text, span, reason: "rejected", message: "A step was proposed for this sentence but did not pass the checks." });
    else out.push({ sentence: c.text, span, reason: "not_a_step", message: "The AI judged that this sentence is not a step." });
  }
  return out;
}

async function runSentence(c: Candidate, title: string, provider: InferenceProvider, options: AnalyseOptions): Promise<ChunkRun> {
  try {
    const outcome = await provider.analyseSentence!(c.text, title, options);
    const parsed = parseSentenceAnswer(outcome.rawText);
    if (!parsed.ok)
      return { chunk: c, origin: outcome.origin, latencyMs: outcome.latencyMs, proposal: null, error: { code: parsed.code, message: parsed.message } };
    const tasks = tasksFromSentence(c, parsed.answer);
    return { chunk: c, origin: outcome.origin, model: outcome.detail, latencyMs: outcome.latencyMs, proposal: { tasks, unknowns: [] } };
  } catch (e) {
    const err =
      e instanceof InferenceError
        ? { code: e.code, message: e.userMessage, diagnostic: e.diagnostic }
        : { code: "PROVIDER_ERROR", message: "The analysis could not be completed." };
    return { chunk: c, origin: null, latencyMs: 0, proposal: null, error: err };
  }
}

/** A sentence with no answer within this time is treated as stalled (watchdog). */
export const SENTENCE_WATCHDOG_MS = 60_000;

/** Run one sentence with a watchdog. `stalled` is true when the watchdog (not the user) stopped it. */
async function runSentenceWatched(
  c: Candidate,
  title: string,
  provider: InferenceProvider,
  options: AnalyseOptions,
): Promise<{ run: ChunkRun; stalled: boolean }> {
  const watch = new AbortController();
  const timer = setTimeout(() => watch.abort(), options.sentenceTimeoutMs ?? SENTENCE_WATCHDOG_MS);
  try {
    const run = await runSentence(c, title, provider, { ...options, signal: AbortSignal.any([options.signal, watch.signal]) });
    const stalled = !!run.error && watch.signal.aborted && !options.signal.aborted;
    return { run: stalled ? { ...run, error: { code: "STALLED", message: "The model on this device stopped answering." } } : run, stalled };
  } finally {
    clearTimeout(timer);
  }
}

/** Batching experiment: several sentences in one prompt, with the watchdog scaled by the batch size. */
async function runGroupWatched(
  group: Candidate[],
  title: string,
  provider: InferenceProvider,
  options: AnalyseOptions,
): Promise<{ runs: ChunkRun[]; stalled: boolean }> {
  if ((group.length === 1 && provider.analyseSentence) || !provider.analyseBatch) {
    const { run, stalled } = await runSentenceWatched(group[0], title, provider, options);
    return { runs: [run], stalled };
  }
  const watch = new AbortController();
  const timer = setTimeout(() => watch.abort(), (options.sentenceTimeoutMs ?? SENTENCE_WATCHDOG_MS) * group.length);
  const fail = (code: string, message: string, origin: ChunkRun["origin"] = null) =>
    group.map((c) => ({ chunk: c, origin, latencyMs: 0, proposal: null, error: { code, message } }) as ChunkRun);
  try {
    const outcome = await provider.analyseBatch(
      group.map((c) => c.text),
      title,
      { ...options, signal: AbortSignal.any([options.signal, watch.signal]) },
    );
    const parsed = parseBatchAnswer(outcome.rawText, group.length);
    if (!parsed.ok) return { runs: fail("SCHEMA_MISMATCH", parsed.message, outcome.origin), stalled: false };
    const share = Math.round(outcome.latencyMs / group.length);
    return {
      runs: group.map((c, i) => {
        const a = parsed.answers[i];
        if (!a) return { chunk: c, origin: outcome.origin, latencyMs: share, proposal: null, error: { code: "NO_ANSWER", message: "The AI gave no answer for this sentence." } };
        return { chunk: c, origin: outcome.origin, model: outcome.detail, latencyMs: share, proposal: { tasks: tasksFromSentence(c, a), unknowns: [] } };
      }),
      stalled: false,
    };
  } catch (e) {
    const stalled = watch.signal.aborted && !options.signal.aborted;
    if (stalled) return { runs: fail("STALLED", "The model on this device stopped answering."), stalled };
    const err = e instanceof InferenceError ? { code: e.code, message: e.userMessage } : { code: "PROVIDER_ERROR", message: "The analysis could not be completed." };
    return { runs: fail(err.code, err.message), stalled: false };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The sentence loop behind sentence mode. Code picked the candidates; the model judges each one on its own; after
 * each sentence the steps so far are verified against the WHOLE notice and reported (progressive results).
 * Watchdog: a sentence with no answer in 60 s is aborted, the device session is reset once and the sentence retried;
 * a second stall stops the run with `stalled` (remaining sentences listed) instead of hanging. Cancel keeps finished steps.
 * Never throws.
 */
async function sentenceLoop(
  notice: string,
  all: Candidate[],
  todo: Candidate[],
  prior: ChunkRun[],
  provider: InferenceProvider,
  options: AnalyseOptions,
): Promise<AnalysisResult> {
  const title = noticeTitle(notice, all);
  const runs: ChunkRun[] = [...prior];
  const processed = () => all.filter((c) => runs.some((r) => r.chunk.index === c.index));
  let stalls = 0;
  const size = Math.max(1, options.batchSize ?? 1);
  const groups: Candidate[][] = [];
  for (let i = 0; i < todo.length; i += size) groups.push(todo.slice(i, i + size));
  let done = 0;
  for (let g = 0; g < groups.length; g++) {
    if (options.signal.aborted) break;
    const group = groups[g];
    let { runs: got, stalled } = await runGroupWatched(group, title, provider, options);
    if (stalled) {
      stalls++;
      if (stalls === 1) {
        provider.reset?.();
        ({ runs: got, stalled } = await runGroupWatched(group, title, provider, options));
        if (stalled) stalls++;
      }
      if (stalled) {
        runs.push(...got);
        const finished = processed();
        return {
          ...finalize(notice, finished.length ? finished : group, runs, "sentence"),
          stalled: {
            // The stalled sentences are included: basic reading or the cloud can still cover them.
            remaining: todo.slice(done),
            message: "The model on this device stopped answering, so the rest of your notice was not checked.",
          },
        };
      }
    }
    runs.push(...got);
    done += group.length;
    options.onChunk?.(done, todo.length);
    const stop = got.find((r) => r.error && STOP_CODES.includes(r.error.code) && r.error.code !== "CANCELLED");
    if (stop) return { ok: false, stage: "inference", code: stop.error!.code, message: stop.error!.message, diagnostic: stop.error!.diagnostic };
    if (options.onPartial && g < groups.length - 1)
      options.onPartial({ ...finalize(notice, processed(), runs, "sentence"), partial: { done, total: todo.length } });
  }
  const anyStep = runs.some((r) => r.proposal && r.proposal.tasks.length > 0);
  if (options.signal.aborted) {
    if (!anyStep) return { ok: false, stage: "inference", code: "CANCELLED", message: "The analysis was cancelled." };
    return { ...finalize(notice, processed(), runs, "sentence"), cancelled: true };
  }
  if (runs.length > 0 && runs.every((r) => r.error)) {
    const first = runs[0];
    return { ok: false, stage: first.origin ? "parse" : "inference", code: first.error!.code, message: first.error!.message, diagnostic: first.error!.diagnostic };
  }
  return finalize(notice, all, runs, "sentence");
}

/** Sentence mode on a whole notice. */
export async function analyseBySentence(rawNotice: string, provider: InferenceProvider, options: AnalyseOptions): Promise<AnalysisResult> {
  const v = validateNotice(rawNotice);
  if (!v.ok) return { ok: false, stage: "input", code: v.code, message: v.message };
  if (!provider.analyseSentence && !provider.analyseBatch) return analyseNotice(rawNotice, provider, options, DEFAULT_CHUNK_CAP);
  const candidates = candidateSentences(v.text);
  return sentenceLoop(v.text, candidates, candidates, [], provider, options);
}

/** After a stall: check the remaining sentences with `provider` (e.g. the cloud, after consent) and merge. */
export async function continueBySentence(prev: AnalysisOk, provider: InferenceProvider, options: AnalyseOptions): Promise<AnalysisResult> {
  if (!prev.stalled || !provider.analyseSentence) return prev;
  const all = candidateSentences(prev.notice);
  const keep = prev.runs.filter((r) => !r.error);
  const todo = all.filter((c) => !keep.some((r) => r.chunk.index === c.index));
  return sentenceLoop(prev.notice, all, todo, keep, provider, options);
}

/** Basic reading of only the sentences the model did not check (no AI). */
export function remainingText(prev: AnalysisOk): string {
  return (prev.stalled?.remaining ?? []).map((c) => c.text).join("\n");
}

/** Dispatch on the on-device extraction method. */
export function analyseWithMethod(rawNotice: string, provider: InferenceProvider, options: AnalyseOptions, method: DeviceMethod, chunkCap = DEFAULT_CHUNK_CAP) {
  if (method === "sentence") return analyseBySentence(rawNotice, provider, options);
  if (method === "batch") return analyseBySentence(rawNotice, provider, { ...options, batchSize: BATCH_SIZE });
  return analyseNotice(rawNotice, provider, options, method === "chunk" ? chunkCap : undefined);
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
  return finalize(v.text, chunks, runs, chunkCap ? "chunk" : "single");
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
  return finalize(prev.notice, prev.chunks, [...prev.runs.filter((r) => r.proposal), ...extra], prev.method);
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
        method: r.method,
        chunks: r.chunks.length,
        unturned: r.unturned?.length,
        failedChunks: r.runs.filter((x) => x.error).length,
        status: r.plan.status,
        counts: r.plan.counts,
        policy: r.plan.policyVersion,
      }
    : { ok: false, stage: r.stage, code: r.code };
}
