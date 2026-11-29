"use client";

import Link from "next/link";
import { type Ref, useMemo, useState } from "react";
import { buildIcs } from "@/core/ics";
import type { DeviceMethod } from "@/core/sentence-prompt";
import type { EvidenceStatus, VerifiedTask } from "@/core/schema";
import type { AnalysisOk } from "@/workflow/analyse";
import { C } from "../copy";
import { Button, Chip, Disclosure, Status, type StatusKind } from "../_ui/ui";
import { Ask } from "./Ask";
import { ReaderBar, useReader } from "./ReaderBar";
import type { Origin } from "@/core/origin";

const KIND: Record<EvidenceStatus, StatusKind> = { supported: "found", needs_review: "check", unsupported: "missing" };

function stepLine(t: VerifiedTask, n: number, total: number): string {
  const parts = [C.results.stepOf(n, total), t.action];
  if (t.dates.length) parts.push(C.results.deadline(t.dates.join(", ")));
  if (t.amounts.length) parts.push(C.results.fee(t.amounts.join(", ")));
  if (t.condition) parts.push(C.results.appliesIf(t.condition));
  parts.push(C.results.status[t.evidence.status]);
  return parts.join(", ");
}

export function Results({
  result,
  ref,
  sample,
  busy,
  online,
  gaps,
  onRecheck,
  onFinishCloud,
  onBasicRest,
  onToast,
  technical,
  ask,
}: {
  ask?: { canDevice: boolean; canCloud: boolean; run: (q: string, where: "device" | "cloud") => Promise<{ raw: string; origin: Origin }> };
  result: AnalysisOk;
  ref?: Ref<HTMLHeadingElement>;
  sample: boolean;
  busy: boolean;
  online: boolean;
  gaps: number;
  onRecheck: () => void;
  onFinishCloud: () => void;
  onBasicRest: () => void;
  onToast: (m: string) => void;
  technical: { method: DeviceMethod; onMethod: (m: DeviceMethod) => void; browser: string | null };
}) {
  const { plan, notice } = result;
  const steps = useMemo(() => plan.tasks.filter((t) => t.evidence.status !== "unsupported"), [plan]);
  const rejected = plan.tasks.filter((t) => t.evidence.status === "unsupported");
  const found = steps.filter((t) => t.evidence.status === "supported").length;
  const toCheck = steps.length - found;
  const [done, setDone] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);

  // "Also in your notice": sentences flagged by code (unturned + possible omissions), each listed once.
  const also = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const s of [...(result.unturned ?? []).map((u) => u.sentence), ...plan.omissions.map((o) => o.sentence)]) {
      if (seen.has(s) || steps.some((t) => t.evidence.quote.includes(s))) continue;
      seen.add(s);
      out.push(s);
    }
    return out;
  }, [result.unturned, plan.omissions, steps]);

  const unknowns = [...plan.followUps.map((f) => f.question)];
  const origins = steps.map((t) => t.origin);
  const onDevice = origins.filter((o) => o === "on_device").length;
  const inCloud = origins.filter((o) => o === "in_cloud").length;
  const ics = useMemo(() => buildIcs(notice, steps), [notice, steps]);

  const items = useMemo(
    () => [C.results.summary(steps.length, found, toCheck), ...steps.map((t, i) => stepLine(t, i + 1, steps.length))],
    [steps, found, toCheck],
  );
  const reader = useReader(items);

  const saveIcs = () => {
    if (!ics.ics) return;
    const url = URL.createObjectURL(new Blob([ics.ics], { type: "text/calendar" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "accessbridge-dates.ics";
    a.click();
    URL.revokeObjectURL(url);
    onToast(C.results.calendarDone);
  };

  const active = plan.tasks.find((t) => t.id === open)?.evidence.span ?? null;

  return (
    <section aria-labelledby="results-h" className="section stack">
      <div className="title-block">
        <h2 id="results-h" ref={ref} tabIndex={-1}>
          {C.results.heading}
        </h2>
        <p aria-live="polite">
          {steps.length ? C.results.summary(steps.length, found, toCheck) : C.results.none}
          {sample && <span className="muted"> · {C.workspace.sampleLabel}</span>}
        </p>
        {result.partial && (
          <p className="muted small" role="status">
            {C.results.partial(result.partial.done, result.partial.total)}
          </p>
        )}
        {result.cancelled && <p className="muted small">{C.results.cancelled}</p>}
        {!steps.length && <p className="muted small">{C.results.noneHelp}</p>}
      </div>

      {steps.length > 0 && !result.partial && (
        <>
          <ReaderBar s={reader.s} dispatch={reader.dispatch} noVoice={reader.noVoice} total={steps.length} />
          {ics.events > 0 && (
            <div className="row">
              <Button variant="secondary" onClick={saveIcs}>
                {C.results.calendar}
              </Button>
            </div>
          )}
        </>
      )}

      {result.stalled && (
        <div className="note note-check stack-sm" role="region" aria-label={C.results.stalled}>
          <p>{C.results.stalled}</p>
          <div className="row">
            <Button variant="secondary" onClick={onFinishCloud} disabled={busy || !online}>
              {C.results.finishCloud}
            </Button>
            <Button variant="quiet" onClick={onBasicRest}>
              {C.results.finishBasic}
            </Button>
          </div>
        </div>
      )}

      {plan.injection.length > 0 && (
        <div className="note note-missing" role="region" aria-label={C.results.injectionTitle}>
          <p>
            <strong>{C.results.injectionTitle}.</strong> {C.results.injection}
          </p>
        </div>
      )}
      {plan.conflicts.length > 0 && (
        <div className="note note-check stack-sm" role="region" aria-label={C.results.conflictsTitle}>
          <h3>{C.results.conflictsTitle}</h3>
          {plan.conflicts.map((c, i) => (
            <p key={i}>{c.message}</p>
          ))}
        </div>
      )}

      {steps.length > 0 && (
        <ol className="steps" aria-label={C.results.heading}>
          {steps.map((t, i) => (
            <Step
              key={t.id}
              task={t}
              n={i + 1}
              total={steps.length}
              done={done.has(t.id)}
              open={open === t.id}
              onToggle={() =>
                setDone((p) => {
                  const next = new Set(p);
                  if (next.has(t.id)) next.delete(t.id);
                  else next.add(t.id);
                  return next;
                })
              }
              onShow={() => setOpen((o) => (o === t.id ? null : t.id))}
              onPlay={result.partial ? undefined : () => reader.dispatch({ type: "goto", index: i + 1 })}
            />
          ))}
        </ol>
      )}

      {unknowns.length > 0 && (
        <div className="stack-sm">
          <h3>{C.results.unknownsTitle}</h3>
          <ul>
            {unknowns.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </div>
      )}

      {ask && !sample && !result.partial && (ask.canDevice || ask.canCloud) && (
        <Ask notice={notice} canDevice={ask.canDevice} canCloud={ask.canCloud} run={ask.run} />
      )}

      {gaps > 0 && online && !sample && (
        <div className="stack-sm">
          <Button variant="secondary" onClick={onRecheck} disabled={busy}>
            {C.results.recheck(gaps)}
          </Button>
          <p className="muted small">{C.results.recheckHelp}</p>
        </div>
      )}

      {also.length > 0 && (
        <Disclosure summary={`${C.results.alsoTitle} (${also.length})`}>
          <p className="muted small">{C.results.alsoHelp}</p>
          <ul>
            {also.map((s, i) => (
              <li key={i}>“{s}”</li>
            ))}
          </ul>
        </Disclosure>
      )}

      {rejected.length > 0 && (
        <Disclosure summary={`${C.results.notStepsTitle} (${rejected.length})`}>
          <p className="muted small">{C.results.notSteps}</p>
          <ul>
            {rejected.map((t) => (
              <li key={t.id}>{t.action}</li>
            ))}
          </ul>
        </Disclosure>
      )}

      <Disclosure summary={C.results.noticeTitle} open={!!active}>
        <div className="notice-view" tabIndex={0} role="region" aria-label={C.results.noticeTitle}>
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
      </Disclosure>

      <p className="muted small">
        {C.results.trust} <Link href="/how-we-check">{C.common.howWeCheck}</Link>
      </p>

      <Disclosure summary={C.common.techDetails}>
        <dl className="stack-sm small">
          <div>
            <dt>
              <strong>{C.tech.where}</strong>
            </dt>
            <dd>
              {sample
                ? C.workspace.sampleLabel
                : onDevice && inCloud
                  ? C.results.mixed(onDevice, inCloud)
                  : inCloud
                    ? "Google Gemini in the cloud, through Firebase AI Logic"
                    : "Chrome's built-in model on this device, through Firebase AI Logic"}
            </dd>
          </div>
          <div>
            <dt>
              <strong>{C.tech.model}</strong>
            </dt>
            <dd>{[...new Set(steps.map((t) => t.model).filter(Boolean))].join(", ") || "—"}</dd>
          </div>
          <div>
            <dt>
              <strong>{C.tech.method}</strong>
            </dt>
            <dd>
              {C.tech.methodNames[result.method]} · {C.tech.sentences}: {result.chunks.length} · {C.tech.time}: {result.latencyMs.toLocaleString()} ms
            </dd>
          </div>
          <div>
            <dt>
              <label htmlFor="device-method">
                <strong>{C.tech.deviceMethod}</strong>
              </label>
            </dt>
            <dd>
              <select id="device-method" value={technical.method} onChange={(e) => technical.onMethod(e.target.value as DeviceMethod)}>
                <option value="sentence">{C.tech.methodNames.sentence}</option>
                <option value="chunk">{C.tech.methodNames.chunk}</option>
              </select>
            </dd>
          </div>
          {technical.browser && (
            <div>
              <dt>
                <strong>{C.tech.browser}</strong>
              </dt>
              <dd>{technical.browser}</dd>
            </div>
          )}
          <div>
            <dt>
              <strong>{C.tech.policy}</strong>
            </dt>
            <dd>{plan.policyVersion}</dd>
          </div>
          <div>
            <dt>
              <strong>{C.tech.issues}</strong>
            </dt>
            <dd>
              {plan.tasks
                .filter((t) => t.evidence.issues.length)
                .map((t) => `${t.id}: ${t.evidence.issues.map((x) => x.code).join(", ")}`)
                .join(" · ") || "—"}
            </dd>
          </div>
        </dl>
      </Disclosure>
    </section>
  );
}

function Step({
  task,
  n,
  total,
  done,
  open,
  onToggle,
  onShow,
  onPlay,
}: {
  task: VerifiedTask;
  n: number;
  total: number;
  done: boolean;
  open: boolean;
  onToggle: () => void;
  onShow: () => void;
  onPlay?: () => void;
}) {
  const warnings = task.evidence.issues.filter((i) => i.severity !== "info" || i.code === "DATE_RELATIVE" || i.code === "RELATIVE_TO_EVENT");
  return (
    <li className="card step stack-sm" data-done={done}>
      <div className="step-head">
        <span className="step-num" aria-hidden="true">
          {n}
        </span>
        <h3 className="step-action">
          <span className="sr-only">{C.results.stepOf(n, total)}, </span>
          {task.action}
        </h3>
      </div>
      <div className="step-body stack-sm">
        {(task.dates.length > 0 || task.amounts.length > 0 || task.condition || task.origin) && (
          <div className="chips">
            {task.dates.length > 0 && <Chip>{C.results.deadline(task.dates.join(", "))}</Chip>}
            {task.amounts.length > 0 && <Chip>{C.results.fee(task.amounts.join(", "))}</Chip>}
            {task.condition && <Chip>{C.results.appliesIf(task.condition)}</Chip>}
            {task.origin && <Chip>{C.results.origin[task.origin]}</Chip>}
          </div>
        )}
        <p>
          <Status kind={KIND[task.evidence.status]}>{C.results.status[task.evidence.status]}</Status>
        </p>
        {warnings.map((w, i) => (
          <p key={i} className="muted">
            {w.message}
          </p>
        ))}
        {open && <blockquote className="quote">{task.evidence.quote}</blockquote>}
        <div className="row">
          <Button variant="quiet" onClick={onShow} aria-expanded={open}>
            {open ? C.results.hideWhere : C.results.showWhere}
          </Button>
          {onPlay && (
            <Button variant="quiet" onClick={onPlay} aria-label={`${C.reader.playStep}: ${C.results.stepOf(n, total)}`}>
              {C.reader.playStep}
            </Button>
          )}
          <label className="check">
            <input type="checkbox" checked={done} onChange={onToggle} />
            {C.results.done}
          </label>
        </div>
      </div>
    </li>
  );
}
