"use client";

import { useEffect, useRef, useState } from "react";
import type { VerifiedTask } from "@/domain/schema";
import { StatusBadge, Tiers } from "./Results";
import { TIER_TEXT } from "@/domain/wording";

/**
 * One step at a time. The step text sits in a polite live region so a screen
 * reader announces the current step, its position and its evidence on change.
 * Speech output is optional, never automatic, and always stoppable.
 */
export function Walkthrough({
  tasks,
  done,
  onToggle,
  onShow,
}: {
  tasks: VerifiedTask[];
  done: Set<string>;
  onToggle: (id: string) => void;
  onShow: (id: string) => void;
}) {
  const [i, setI] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const speechOk = typeof window !== "undefined" && "speechSynthesis" in window;
  const lastSpoken = useRef("");

  const t = tasks[Math.min(i, tasks.length - 1)];
  const total = tasks.length;

  useEffect(() => {
    onShow(t.id);
  }, [t.id, onShow]);

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const text = [
    `Step ${i + 1} of ${total}.`,
    t.action + ".",
    t.mandatory ? "Required." : "Optional or conditional.",
    t.condition ? `Applies if: ${t.condition}.` : "",
    t.dates.length ? `Date: ${t.dates.join(", ")}.` : "",
    t.amounts.length ? `Amount: ${t.amounts.join(", ")}.` : "",
    `Evidence from your notice: ${t.evidence.quote}`,
    `Source located: ${t.tiers.sourceLocated ? "yes" : "no"}.`,
    `Machine check of values: ${TIER_TEXT.consistency[t.tiers.consistency]}`,
    `Your confirmation: ${done.has(t.id) ? TIER_TEXT.user.yes : TIER_TEXT.user.no}`,
    t.evidence.status !== "supported" ? "This step has warnings; review it before relying on it." : "",
  ]
    .filter(Boolean)
    .join(" ");

  const speak = () => {
    if (!speechOk) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en";
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    lastSpoken.current = text;
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };
  const stop = () => {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  };
  const go = (n: number) => {
    stop();
    setI(Math.max(0, Math.min(total - 1, n)));
  };

  return (
    <section aria-labelledby="walk-h" className="card">
      <h3 id="walk-h" style={{ marginTop: 0 }}>Step-by-step</h3>
      <div aria-live="polite" aria-atomic="true" data-testid="walk-current">
        <p className="help" style={{ margin: 0 }}>Step {i + 1} of {total}</p>
        <p className="step-title" style={{ fontSize: "1.3rem", margin: "0.2rem 0" }}>{t.action}</p>
        <p style={{ margin: "0.2rem 0" }}>
          <StatusBadge status={t.evidence.status} /> <span className="badge info">{t.mandatory ? "Required" : "Optional or conditional"}</span>
        </p>
        <Tiers task={t} confirmed={done.has(t.id)} />
        {t.condition && <p style={{ margin: "0.3rem 0" }}><strong>Applies if:</strong> {t.condition}</p>}
        {t.dates.length > 0 && <p style={{ margin: "0.3rem 0" }}><strong>Date:</strong> {t.dates.join(", ")}</p>}
        {t.amounts.length > 0 && <p style={{ margin: "0.3rem 0" }}><strong>Amount:</strong> {t.amounts.join(", ")}</p>}
        <p style={{ margin: "0.3rem 0 0" }}><strong>Evidence from your notice:</strong></p>
        <blockquote className="evidence">{t.evidence.quote}</blockquote>
        {t.evidence.issues.length > 0 && (
          <ul>
            {t.evidence.issues.map((x, k) => (
              <li key={k}>{x.message}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="toolbar" role="group" aria-label="Step controls">
        <button type="button" className="btn secondary" onClick={() => go(i - 1)} disabled={i === 0}>
          Previous step
        </button>
        <button type="button" className="btn secondary" onClick={() => go(i + 1)} disabled={i === total - 1}>
          Next step
        </button>
        <button type="button" className="btn" onClick={() => onToggle(t.id)} aria-pressed={done.has(t.id)}>
          {done.has(t.id) ? "Marked as checked (press to undo)" : "I have checked this step"}
        </button>
        {speechOk ? (
          <>
            <button type="button" className="btn secondary" onClick={speak}>
              {speaking ? "Repeat from start" : "Read this step aloud"}
            </button>
            <button type="button" className="btn secondary" onClick={stop} disabled={!speaking}>
              Stop reading
            </button>
          </>
        ) : (
          <span className="help">Read-aloud is not available in this browser. Your screen reader can read the step above.</span>
        )}
      </div>
    </section>
  );
}
