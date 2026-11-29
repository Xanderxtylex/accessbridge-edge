"use client";

import { useId, useState } from "react";
import { type AskVerdict, QUESTION_MAX, checkAnswer } from "@/core/ask";
import type { Origin } from "@/core/origin";
import { C } from "../copy";
import { Button, Chip, Status } from "../_ui/ui";

/**
 * "Ask about this notice": single-turn, on this device first; the cloud only through an explicit "Ask in the cloud".
 * Code decides what is shown (src/core/ask.ts): an answer is shown only with a sentence that is really in the notice.
 */
export function Ask({
  notice,
  canDevice,
  canCloud,
  run,
}: {
  notice: string;
  canDevice: boolean;
  canCloud: boolean;
  run: (question: string, where: "device" | "cloud") => Promise<{ raw: string; origin: Origin }>;
}) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState(false);
  const [out, setOut] = useState<{ v: AskVerdict; origin: Origin } | { error: string } | null>(null);
  const id = useId();

  const go = async (where: "device" | "cloud") => {
    if (!q.trim()) {
      setHint(true);
      return;
    }
    setBusy(true);
    setOut(null);
    try {
      const r = await run(q.trim(), where);
      setOut({ v: checkAnswer(notice, r.raw), origin: r.origin });
    } catch {
      setOut({ error: C.ask.failed });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="stack-sm" aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>{C.ask.title}</h3>
      <label className="label" htmlFor={`${id}-q`}>
        {C.ask.label}
      </label>
      <input
        id={`${id}-q`}
        type="text"
        value={q}
        maxLength={QUESTION_MAX}
        onChange={(e) => {
          setQ(e.target.value);
          setHint(false);
        }}
        onKeyDown={(e) => e.key === "Enter" && canDevice && !busy && go("device")}
        aria-describedby={`${id}-help`}
      />
      <p id={`${id}-help`} className={hint ? "status status-check" : "muted small"}>
        {hint ? C.ask.empty : C.ask.help}
      </p>
      <div className="row">
        {canDevice && (
          <Button variant="secondary" onClick={() => go("device")} disabled={busy}>
            {busy ? C.ask.working : C.ask.ask}
          </Button>
        )}
        {!canDevice && canCloud && (
          <Button variant="secondary" onClick={() => go("cloud")} disabled={busy}>
            {busy ? C.ask.working : C.ask.askCloud}
          </Button>
        )}
      </div>
      {!canDevice && canCloud && <p className="muted small">{C.ask.cloudNote}</p>}
      <div role="status" aria-live="polite" className="stack-sm">
        {out && "error" in out && <p>{out.error}</p>}
        {out && "v" in out && out.v.kind === "not_said" && (
          <>
            <p>
              <strong>{C.ask.notSaid}</strong> {C.ask.notSaidHelp}
            </p>
            {out.v.note && <p className="muted small">{out.v.note}</p>}
          </>
        )}
        {out && "v" in out && out.v.kind !== "not_said" && (
          <div className="card stack-sm">
            <p className="step-action">{out.v.answer}</p>
            <div className="chips">
              <Chip>{C.ask.madeOn[out.origin]}</Chip>
            </div>
            <p>
              <Status kind={out.v.kind === "found" ? "found" : "check"}>{out.v.kind === "found" ? C.results.status.supported : C.results.status.needs_review}</Status>
            </p>
            {out.v.kind === "check" && <p className="muted">{out.v.reason}</p>}
            <blockquote className="quote">{out.v.quote}</blockquote>
          </div>
        )}
      </div>
    </section>
  );
}
