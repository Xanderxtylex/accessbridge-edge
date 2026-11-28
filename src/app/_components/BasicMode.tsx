"use client";

import { type Ref, useState } from "react";
import { type Fact, type FactSheet, factsToSpeech } from "@/core/facts";
import { speak, stopSpeaking } from "./speech";

const KIND_LABEL: Record<Fact["kind"], string> = {
  date: "Date",
  amount: "Amount",
  deadline_cue: "Deadline word",
  relative_date: "Relative date",
  link: "Link",
  email: "E-mail",
  requirement_cue: "Requirement word",
};

/**
 * BASIC MODE: no AI. The text was read on this device and key facts were found by deterministic code.
 * Nothing here is a step or an instruction; it is a list of facts with the sentence each one comes from.
 */
export function BasicMode({ sheet, notice, reason, ref }: { sheet: FactSheet; notice: string; reason: string; ref?: Ref<HTMLHeadingElement> }) {
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const facts = sheet.facts.filter((f) => f.kind !== "deadline_cue" && f.kind !== "requirement_cue");
  const sentences = new Map<number, Fact[]>();
  for (const f of sheet.facts) {
    const list = sentences.get(f.sentence.start) ?? [];
    list.push(f);
    sentences.set(f.sentence.start, list);
  }
  const say = (lines: string[]) => {
    const info = speak(lines);
    setVoiceNote(
      info.available
        ? info.local
          ? `Reading aloud with ${info.name}, a voice on this device.`
          : `Reading aloud with ${info.name}. This voice may use an online speech service.`
        : "No speech voice is available on this device right now. The text is on screen for your screen reader.",
    );
  };
  return (
    <section aria-labelledby="basic-h">
      <h2 id="basic-h" ref={ref} tabIndex={-1}>
        2. Basic mode: key facts
      </h2>
      <div className="banner info" role="region" aria-label="About basic mode">
        <h3>Basic mode: text read and key facts found by code, no AI steps.</h3>
        <p style={{ margin: 0 }}>
          {reason} Everything below comes from your notice; nothing was sent anywhere. These are facts, not a checklist:
          read the sentences to decide what to do.
        </p>
      </div>
      {sheet.dateFormat.reason && <p className="help">Numeric dates are read {sheet.dateFormat.order === "mdy" ? "month first" : "day first"} because {sheet.dateFormat.reason}.</p>}
      <div className="toolbar">
        <button type="button" className="btn secondary" onClick={() => say(factsToSpeech(sheet))} disabled={facts.length === 0}>
          Read the key facts aloud
        </button>
        <button type="button" className="btn secondary" onClick={() => say(notice.split(/\n+/).filter(Boolean))}>
          Read the whole notice aloud
        </button>
        <button type="button" className="btn secondary" onClick={() => stopSpeaking()}>
          Stop reading
        </button>
      </div>
      {voiceNote && <p role="status">{voiceNote}</p>}
      {facts.length === 0 ? (
        <p>No dates, amounts or links were found in this text.</p>
      ) : (
        <ul className="facts">
          {[...sentences.values()]
            .filter((fs) => fs.some((f) => KIND_LABEL[f.kind] && f.kind !== "deadline_cue" && f.kind !== "requirement_cue"))
            .map((fs) => (
              <li key={fs[0].sentence.start}>
                <blockquote className="evidence">{fs[0].sentence.text}</blockquote>
                <ul>
                  {fs
                    .filter((f) => f.kind !== "deadline_cue" && f.kind !== "requirement_cue")
                    .map((f, i) => (
                      <li key={i}>
                        <strong>{KIND_LABEL[f.kind]}:</strong> {f.text}
                        {f.kind === "date" && f.reading && f.reading !== f.text && <> ({f.reading})</>}
                        {f.kind === "relative_date" && f.reading && <> — {f.reading}</>}
                        {f.needsReview && <span className="badge warn"> <span aria-hidden="true">!</span>Needs review</span>}
                      </li>
                    ))}
                  {fs.some((f) => f.kind === "deadline_cue") && <li>This sentence has deadline wording.</li>}
                  {fs.some((f) => f.kind === "requirement_cue") && <li>This sentence has requirement wording (such as “must”).</li>}
                </ul>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}
