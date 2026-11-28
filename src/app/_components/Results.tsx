"use client";

import { type ReactNode, type Ref, useEffect, useMemo, useRef, useState } from "react";
import { describeOrigin } from "@/ai/types";
import type { Origin } from "@/core/origin";
import type { EvidenceStatus, VerifiedTask } from "@/core/schema";
import type { AnalysisResult } from "@/workflow/analyse";
import { TIER_TEXT } from "@/core/wording";
import { Walkthrough } from "./Walkthrough";

type Ok = Extract<AnalysisResult, { ok: true }>;

const FLAG: Record<EvidenceStatus, { text: string; cls: string; icon: string }> = {
  supported: { text: "No warnings", cls: "info", icon: "–" },
  needs_review: { text: "Has warnings: review before relying on it", cls: "warn", icon: "!" },
  unsupported: { text: "Source not located", cls: "bad", icon: "✕" },
};

export function StatusBadge({ status }: { status: EvidenceStatus }) {
  const s = FLAG[status];
  return (
    <span className={`badge ${s.cls}`}>
      <span aria-hidden="true">{s.icon}</span>
      {s.text}
    </span>
  );
}

/**
 * Three SEPARATE trust tiers (see src/core/wording.ts):
 * (a) source located, (b) machine-checked consistency of values, (c) the user's own confirmation.
 */
export function Tiers({ task, confirmed }: { task: VerifiedTask; confirmed: boolean }) {
  const t = task.tiers;
  return (
    <ul className="tiers" aria-label={`Trust checks for step ${task.order}`}>
      <li>
        <span className={`badge ${t.sourceLocated ? "info" : "bad"}`}>
          <span aria-hidden="true">{t.sourceLocated ? "①" : "✕"}</span>Source located
        </span>{" "}
        {t.sourceLocated ? TIER_TEXT.sourceLocated.yes : TIER_TEXT.sourceLocated.no}
        {t.quoteSupport === "weak" && (
          <>
            {" "}
            <span className="badge warn">
              <span aria-hidden="true">!</span>Quote may not support this step
            </span>{" "}
            {TIER_TEXT.quoteSupport.weak}
          </>
        )}
      </li>
      <li>
        <span className={`badge ${t.consistency === "consistent" ? "info" : t.consistency === "inconsistent" ? "warn" : "info"}`}>
          <span aria-hidden="true">②</span>Machine check of values
        </span>{" "}
        {TIER_TEXT.consistency[t.consistency]}
      </li>
      <li>
        <span className={`badge ${confirmed ? "ok" : "warn"}`}>
          <span aria-hidden="true">③</span>Your confirmation
        </span>{" "}
        {confirmed ? TIER_TEXT.user.yes : TIER_TEXT.user.no}
      </li>
    </ul>
  );
}

const ORIGIN_SHORT: Record<Origin, string> = { on_device: "Produced on this device", in_cloud: "Produced in the cloud", sample: "Stored sample" };

export function OriginBadge({ origin, model }: { origin: Origin | null; model?: string | null }) {
  if (!origin) return null;
  return <span className="badge info">{ORIGIN_SHORT[origin]}{model && origin !== "sample" ? ` (${model})` : ""}</span>;
}

export function Results({ result, ref, recheck }: { result: Ok; ref?: Ref<HTMLDivElement>; recheck?: ReactNode }) {
  const { plan, notice, origin, latencyMs, originCounts, runs } = result;
  const failedRuns = runs.filter((r) => r.error);
  const checklist = useMemo(() => plan.tasks.filter((t) => t.evidence.status !== "unsupported"), [plan]);
  const rejected = plan.tasks.filter((t) => t.evidence.status === "unsupported");
  const [done, setDone] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const originInfo = describeOrigin(origin, originCounts);
  const bannerCls = plan.status === "checked" ? "ok" : plan.status === "needs_review" ? "warn" : "bad";
  const bannerTitle =
    plan.status === "checked"
      ? "A source was found for every step. Your confirmation is still needed."
      : plan.status === "needs_review"
        ? "Some of this needs your review"
        : "No reliable checklist could be made";

  const toggle = (id: string) =>
    setDone((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const active = plan.tasks.find((t) => t.id === activeId)?.evidence.span ?? null;
  useEffect(() => {
    noticeRef.current?.querySelector("mark")?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  return (
    <section aria-labelledby="results-h">
      <h2 id="results-h" ref={ref} tabIndex={-1}>2. Your checklist</h2>

      <div className={`banner ${bannerCls}`} role="region" aria-label="Overall result">
        <h3>{bannerTitle}</h3>
        <p style={{ margin: 0 }}>{plan.statusReason}</p>
      </div>

      <div className="card" aria-labelledby="origin-h" role="region">
        <h3 id="origin-h" style={{ marginTop: 0 }}>How this was produced</h3>
        <p style={{ margin: 0 }}>
          <strong>{originInfo.label}</strong>
          {origin !== "sample" && <> · {latencyMs.toLocaleString()} ms</>}
        </p>
        <p className="help" style={{ margin: "0.3rem 0 0" }}>{originInfo.privacy}</p>
        {result.method === "sentence" ? (
          <p className="help" style={{ margin: "0.3rem 0 0" }}>
            Code picked {result.chunks.length} sentence(s) that may hold a step. The AI looked at each one on its own, and every step was then checked
            against the whole notice.
          </p>
        ) : (
          result.chunks.length > 1 && (
            <p className="help" style={{ margin: "0.3rem 0 0" }}>
              Your notice was analysed in {result.chunks.length} parts, one after another. Every step was then checked against the whole notice.
            </p>
          )
        )}
        {failedRuns.length > 0 && (
          <p style={{ margin: "0.3rem 0 0" }}>
            <strong>{failedRuns.length} part(s) could not be analysed</strong> ({[...new Set(failedRuns.map((r) => r.error!.message))].join(" ")}). Sentences in those parts are listed below as possibly left out.
          </p>
        )}
      </div>

      {plan.injection.length > 0 && (
        <div className="banner bad" role="region" aria-label="Warning: text addressed to an AI">
          <h3>This notice contains text that tries to instruct an AI</h3>
          <p>It was ignored and no step was accepted from it:</p>
          <ul>
            {plan.injection.map((f, i) => (
              <li key={i}>“{f.sentence}”</li>
            ))}
          </ul>
        </div>
      )}

      {plan.conflicts.length > 0 && (
        <div className="banner warn" role="region" aria-label="Conflicting information">
          <h3>The notice contradicts itself</h3>
          <ul>
            {plan.conflicts.map((c, i) => (
              <li key={i}>{c.message}</li>
            ))}
          </ul>
        </div>
      )}

      {plan.omissions.length > 0 && (
        <div className="banner warn" role="region" aria-label="Possibly missing steps">
          <h3>These sentences may have been left out of the checklist</h3>
          <ul>
            {plan.omissions.map((o, i) => (
              <li key={i}>
                “{o.sentence}” — {o.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.unturned && result.unturned.length > 0 && (
        <div className="banner warn" role="region" aria-label="Sentences not turned into steps">
          <h3>Sentences not turned into steps</h3>
          <p style={{ marginTop: 0 }}>Code flagged these sentences as possibly important, but no checked step came from them. Read them yourself.</p>
          <ul>
            {result.unturned.map((u, i) => (
              <li key={i}>
                “{u.sentence}” — {u.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {recheck}

      {plan.followUps.length > 0 && (
        <div className="banner info" role="region" aria-label="Questions to follow up">
          <h3>Questions to follow up</h3>
          <ul>
            {plan.followUps.map((f, i) => (
              <li key={i}>
                {f.question} <span className="help" style={{ color: "inherit" }}>({f.source === "verifier" ? "found by the checker" : "raised by the AI"})</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {plan.otherQuestions.length > 0 && (
        <details className="card">
          <summary>Other questions the AI raised ({plan.otherQuestions.length}), which do not seem to affect any step</summary>
          <ul>
            {plan.otherQuestions.map((f, i) => (
              <li key={i}>{f.question}</li>
            ))}
          </ul>
        </details>
      )}

      {checklist.length > 0 && (
        <>
          <div className="card">
            <h3 id="progress-h" style={{ marginTop: 0 }}>Your progress</h3>
            <p role="status" aria-live="polite" style={{ margin: 0 }}>
              {done.size} of {checklist.length} steps confirmed by you
            </p>
            <progress className="meter" aria-labelledby="progress-h" max={checklist.length} value={done.size} />
            <p className="help" style={{ marginBottom: 0 }}>
              Ticking a step records that you checked it. Nothing is submitted anywhere and your progress is not saved when you close this page.
            </p>
          </div>

          <Walkthrough tasks={checklist} done={done} onToggle={toggle} onShow={setActiveId} />

          <h3 id="list-h">All steps, in order</h3>
          <ol className="steps" aria-labelledby="list-h">
            {checklist.map((t) => (
              <StepItem key={t.id} task={t} done={done.has(t.id)} onToggle={() => toggle(t.id)} onShow={() => setActiveId(t.id)} />
            ))}
          </ol>
        </>
      )}

      {rejected.length > 0 && (
        <>
          <h3>Not part of your checklist</h3>
          <p className="help">The AI proposed these, but they could not be matched to your notice, so they are not shown as steps.</p>
          <ul>
            {rejected.map((t) => (
              <li key={t.id}>
                <strong>{t.action}</strong> <StatusBadge status="unsupported" />
                <ul>
                  {t.evidence.issues.map((i, k) => (
                    <li key={k}>{i.message}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 id="notice-copy-h">Your notice{active ? " (selected evidence highlighted)" : ""}</h3>
      <div ref={noticeRef} className="notice-view" tabIndex={0} role="region" aria-labelledby="notice-copy-h">
        {active ? (
          <>
            {notice.slice(0, active.start)}
            <mark>{notice.slice(active.start, active.end)}</mark>
            {notice.slice(active.end)}
          </>
        ) : (
          notice
        )}
      </div>
    </section>
  );
}

function StepItem({ task, done, onToggle, onShow }: { task: VerifiedTask; done: boolean; onToggle: () => void; onShow: () => void }) {
  const idBase = `step-${task.id}`;
  return (
    <li className={done ? "done" : undefined}>
      <div className="field-row">
        <input id={`${idBase}-cb`} type="checkbox" checked={done} onChange={onToggle} aria-describedby={`${idBase}-meta`} />
        <label htmlFor={`${idBase}-cb`} className="step-title">
          <span className="sr-only">Step {task.order}: </span>
          {task.action}
        </label>
      </div>
      <p id={`${idBase}-meta`} style={{ margin: "0.3rem 0 0 2.1rem" }}>
        <StatusBadge status={task.evidence.status} /> <span className="badge info">{task.mandatory ? "Required" : "Optional or conditional"}</span>{" "}
        <OriginBadge origin={task.origin} model={task.model} />
      </p>
      <div style={{ marginLeft: "2.1rem" }}>
        <Tiers task={task} confirmed={done} />
        {task.condition && <p style={{ margin: "0.4rem 0" }}><strong>Applies if:</strong> {task.condition}</p>}
        {(task.dates.length > 0 || task.amounts.length > 0) && (
          <p style={{ margin: "0.4rem 0" }}>
            {task.dates.length > 0 && <><strong>Date:</strong> {task.dates.join(", ")}. </>}
            {task.amounts.length > 0 && <><strong>Amount:</strong> {task.amounts.join(", ")}.</>}
          </p>
        )}
        <details>
          <summary>Evidence from your notice</summary>
          <blockquote className="evidence">{task.evidence.quote}</blockquote>
          {task.explanation && <p>{task.explanation}</p>}
          {task.evidence.issues.some((i) => i.severity !== "info") && (
            <>
              <p style={{ marginBottom: 0 }}><strong>Warnings:</strong></p>
              <ul>
                {task.evidence.issues.filter((i) => i.severity !== "info").map((i, k) => (
                  <li key={k}>{i.message}</li>
                ))}
              </ul>
            </>
          )}
          {task.evidence.issues.some((i) => i.severity === "info") && (
            <>
              <p style={{ marginBottom: 0 }}><strong>Note:</strong></p>
              <ul>
                {task.evidence.issues.filter((i) => i.severity === "info").map((i, k) => (
                  <li key={k}>{i.message}</li>
                ))}
              </ul>
            </>
          )}
          <button type="button" className="btn secondary" onClick={onShow}>
            Highlight in notice
          </button>
        </details>
      </div>
    </li>
  );
}
