/**
 * Chunked extraction support: split a notice into sentence-aligned chunks with offsets into the
 * ORIGINAL string, merge per-chunk proposals, and find the chunks tied to gaps for a cloud re-check.
 * Pure; no browser or Node globals.
 */
import type { Origin } from "./origin";
import type { Proposal, ProposedTask, VerifiedPlan } from "./schema";
import { normalizeSimple } from "./text";
import { splitSentences } from "./verify";

/**
 * Default maximum characters per on-device chunk. PROVISIONAL until measured with the dev eval
 * route (/dev/eval); the chosen value and its evidence go in docs/submission/evidence/05-on-device-eval.md.
 */
export const DEFAULT_CHUNK_CAP = 600;

export interface Chunk {
  index: number;
  start: number;
  end: number;
  text: string;
}

export function chunkNotice(source: string, cap = DEFAULT_CHUNK_CAP): Chunk[] {
  const sentences = splitSentences(source);
  const chunks: Chunk[] = [];
  let cur: { start: number; end: number } | null = null;
  for (const s of sentences) {
    if (cur && s.end - cur.start <= cap) {
      cur.end = s.end;
      continue;
    }
    if (cur) chunks.push({ index: chunks.length, start: cur.start, end: cur.end, text: source.slice(cur.start, cur.end) });
    cur = { start: s.start, end: s.end };
  }
  if (cur) chunks.push({ index: chunks.length, start: cur.start, end: cur.end, text: source.slice(cur.start, cur.end) });
  return chunks;
}

export interface ChunkRun {
  chunk: Chunk;
  /** Where THIS chunk was processed, as reported by the runtime. Null when the run failed. */
  origin: Origin | null;
  /** Which model answered (runtime-reported), when known. */
  model?: string;
  latencyMs: number;
  proposal: Proposal | null;
  error?: { code: string; message: string; diagnostic?: string };
}

/**
 * Merge per-chunk proposals. With more than one chunk, task ids are namespaced ("c1.t2") so they stay unique, and the
 * runtime origin of each task is returned alongside (never taken from model output).
 */
export function mergeRuns(runs: ChunkRun[]): { proposal: Proposal; originById: Record<string, Origin>; modelById: Record<string, string> } {
  const tasks: ProposedTask[] = [];
  const unknowns: string[] = [];
  const originById: Record<string, Origin> = {};
  const modelById: Record<string, string> = {};
  const seen = new Set<string>();
  const ordered = [...runs].sort((a, b) => a.chunk.index - b.chunk.index);
  let order = 1;
  const multi = new Set(ordered.map((r) => r.chunk.index)).size > 1;
  for (const r of ordered) {
    if (!r.proposal || !r.origin) continue;
    const chunkTasks = [...r.proposal.tasks].sort((a, b) => a.order - b.order);
    for (const t of chunkTasks) {
      const key = `${normalizeSimple(t.quote)}|${normalizeSimple(t.action)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const base = (multi ? `c${r.chunk.index + 1}.${t.id}` : t.id).slice(0, 36);
      let id = base;
      for (let n = 2; originById[id]; n++) id = `${base}-${n}`;
      tasks.push({ ...t, id, order: order++ });
      originById[id] = r.origin;
      if (r.model) modelById[id] = r.model;
    }
    unknowns.push(...r.proposal.unknowns);
  }
  return { proposal: { tasks, unknowns: unknowns.slice(0, 20) }, originById, modelById };
}

const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start < b.end && b.start < a.end;

/** Chunks that need a second look: they failed, or they contain a sentence the checklist may have left out. */
export function gapChunks(chunks: Chunk[], runs: ChunkRun[], plan: VerifiedPlan): Chunk[] {
  return chunks.filter((c) => {
    const run = runs.find((r) => r.chunk.index === c.index);
    if (!run || run.error || !run.proposal) return true;
    return plan.omissions.some((o) => overlaps(o.span, c));
  });
}

export interface OriginCounts {
  on_device: number;
  in_cloud: number;
  sample: number;
}

export function countOrigins(origins: Origin[]): OriginCounts {
  const c: OriginCounts = { on_device: 0, in_cloud: 0, sample: 0 };
  for (const o of origins) c[o]++;
  return c;
}

/** Overall origin label: a single origin, or "mixed" when steps came from more than one place. */
export function overallOrigin(counts: OriginCounts, fallback: Origin): Origin | "mixed" {
  const kinds = (Object.keys(counts) as Origin[]).filter((k) => counts[k] > 0);
  if (kinds.length > 1) return "mixed";
  return kinds[0] ?? fallback;
}
