/** Scoring for the dev-only eval: recall against hand labels and the verifier's pass rate. Pure. */
import type { VerifiedPlan } from "./schema";

export interface EvalScore {
  labels: number;
  covered: number;
  /** covered / labels */
  recall: number;
  tasks: number;
  supported: number;
  needsReview: number;
  unsupported: number;
  /** supported / tasks (0 when there are no tasks) */
  passRate: number;
  weakSupport: number;
}

export function labelSpans(notice: string, labels: string[]): { start: number; end: number }[] {
  return labels.map((l) => {
    const i = notice.indexOf(l);
    if (i < 0) throw new Error(`label not in notice: ${l.slice(0, 40)}`);
    return { start: i, end: i + l.length };
  });
}

export function scorePlan(notice: string, labels: string[], plan: VerifiedPlan): EvalScore {
  const spans = plan.tasks.filter((t) => t.evidence.status !== "unsupported" && t.evidence.span).map((t) => t.evidence.span!);
  const covered = labelSpans(notice, labels).filter((l) => spans.some((s) => s.start < l.end && l.start < s.end)).length;
  const { supported, needs_review, unsupported } = plan.counts;
  const tasks = plan.tasks.length;
  return {
    labels: labels.length,
    covered,
    recall: labels.length ? covered / labels.length : 0,
    tasks,
    supported,
    needsReview: needs_review,
    unsupported,
    passRate: tasks ? supported / tasks : 0,
    weakSupport: plan.tasks.filter((t) => t.tiers.quoteSupport === "weak").length,
  };
}
