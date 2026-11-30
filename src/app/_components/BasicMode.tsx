"use client";

import { type Ref, useState } from "react";
import { type Fact, type FactSheet, factsToSpeech } from "@/core/facts";
import { C } from "../copy";
import { Button, Chip } from "../_ui/ui";
import { speakWhenReady, stopSpeaking } from "./speech";

type Shown = Exclude<Fact["kind"], "deadline_cue" | "requirement_cue">;

/**
 * BASIC READING: no AI. Facts found by code, each tied to the sentence it comes from. Not a checklist.
 */
export function BasicMode({ sheet, notice, primary, ref }: { sheet: FactSheet; notice: string; primary: boolean; ref?: Ref<HTMLHeadingElement> }) {
  const [voice, setVoice] = useState<string | null>(null);
  const facts = sheet.facts.filter((f): f is Fact & { kind: Shown } => f.kind !== "deadline_cue" && f.kind !== "requirement_cue");
  const bySentence = new Map<number, (Fact & { kind: Shown })[]>();
  for (const f of facts) bySentence.set(f.sentence.start, [...(bySentence.get(f.sentence.start) ?? []), f]);

  const say = (lines: string[]) => {
    void speakWhenReady(lines).then((info) => {
      if (info) setVoice(info.available ? null : "No speech voice is available on this device right now.");
    });
  };

  return (
    <section aria-labelledby="basic-h" className="section stack">
      <div className="title-block">
        <h2 id="basic-h" ref={ref} tabIndex={-1}>
          {C.basic.title}
        </h2>
        <p className="muted">{C.basic.helper}</p>
      </div>
      <div className="row">
        <Button variant={primary ? "primary" : "secondary"} onClick={() => say(factsToSpeech(sheet))} disabled={facts.length === 0}>
          {C.basic.readAll}
        </Button>
        <Button variant="quiet" onClick={() => say(notice.split(/\n+/).filter(Boolean))}>
          {C.workspace.readAloud}
        </Button>
        <Button variant="quiet" onClick={() => stopSpeaking()}>
          {C.workspace.stopReading}
        </Button>
      </div>
      {voice && (
        <p role="status" className="muted small">
          {voice}
        </p>
      )}
      {facts.length === 0 ? (
        <p>{C.basic.none}</p>
      ) : (
        <ul className="steps">
          {[...bySentence.values()].map((fs) => (
            <li key={fs[0].sentence.start} className="card stack-sm">
              <div className="chips">
                {fs.map((f, i) => (
                  <Chip key={i}>
                    {C.basic.kinds[f.kind]}: {f.text}
                  </Chip>
                ))}
              </div>
              {fs
                .filter((f) => f.reading && f.reading !== f.text)
                .map((f, i) => (
                  <p key={i} className={f.needsReview ? "status status-check" : "muted"}>
                    {f.reading}
                  </p>
                ))}
              <blockquote className="quote">{fs[0].sentence.text}</blockquote>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
