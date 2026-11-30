"use client";

import { type Dispatch, useEffect, useReducer, useRef, useState } from "react";
import { C } from "../copy";
import { Button } from "../_ui/ui";
import { type ReaderAction, SHORTCUTS, initialReader, readerReducer } from "./reader-state";
import { pickVoice, speakWhenReady, stopSpeaking } from "./speech";

/**
 * Read aloud: summary, then each step. Previous / Play-Pause / Next, Repeat and speed; local voices preferred.
 * Alt+Shift shortcuts work while results are shown. Status goes to a polite live region.
 */
export function useReader(items: string[]) {
  const [s, dispatch] = useReducer(readerReducer, items.length, initialReader);
  const [noVoice, setNoVoice] = useState(false);
  const items_ = useRef(items);
  // Declared before the speaking effect, so it runs first and the latest text is spoken.
  useEffect(() => {
    items_.current = items;
  }, [items]);

  useEffect(() => {
    if (!s.started) return;
    if (!s.playing) {
      stopSpeaking();
      return;
    }
    // Voices may still be loading (Chrome/Edge fire "voiceschanged" later): wait, then speak this item.
    let live = true;
    void speakWhenReady([items_.current[s.index] ?? ""], s.rate, () => dispatch({ type: "ended" }), () => live).then((info) => {
      if (!info) return;
      setNoVoice(!info.available);
      if (!info.available) dispatch({ type: "stop" });
    });
    return () => {
      live = false;
    };
    // speak once per nonce
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.nonce]);

  useEffect(() => () => void stopSpeaking(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
      const sc = SHORTCUTS.find((x) => x.code === e.code);
      if (!sc) return;
      e.preventDefault();
      dispatch(s.started || sc.action.type !== "toggle" ? sc.action : { type: "start" });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [s.started]);

  return { s, dispatch, noVoice };
}

export function ReaderBar({ s, dispatch, noVoice, total }: { s: ReturnType<typeof useReader>["s"]; dispatch: Dispatch<ReaderAction>; noVoice: boolean; total: number }) {
  const label = s.index === 0 ? C.reader.summary : C.results.stepOf(s.index, total);
  const status = noVoice ? C.reader.noVoice : !s.started ? "" : s.playing ? C.reader.reading(label) : C.reader.paused(label);
  return (
    <div className="stack-sm" role="group" aria-label={C.reader.group}>
      {!s.started ? (
        <div className="row">
          <Button variant="primary" onClick={() => dispatch({ type: "start" })}>
            {C.results.readAll}
          </Button>
        </div>
      ) : (
        <>
          <div className="row">
            <Button variant="secondary" onClick={() => dispatch({ type: "prev" })} disabled={s.index === 0}>
              {C.reader.prev}
            </Button>
            <Button variant="primary" onClick={() => dispatch({ type: "toggle" })} aria-pressed={s.playing}>
              {s.playing ? C.reader.pause : C.reader.play}
            </Button>
            <Button variant="secondary" onClick={() => dispatch({ type: "next" })} disabled={s.index >= s.total - 1}>
              {C.reader.next}
            </Button>
          </div>
          <div className="row">
            <Button variant="quiet" onClick={() => dispatch({ type: "repeat" })}>
              {C.reader.repeat}
            </Button>
            <Button variant="quiet" onClick={() => dispatch({ type: "rate", delta: -1 })} aria-label={C.reader.slower(s.rate)}>
              {C.reader.slowerShort}
            </Button>
            <span className="muted small" aria-hidden="true">
              {C.reader.rate(s.rate)}
            </span>
            <Button variant="quiet" onClick={() => dispatch({ type: "rate", delta: 1 })} aria-label={C.reader.faster(s.rate)}>
              {C.reader.fasterShort}
            </Button>
          </div>
        </>
      )}
      <p role="status" aria-live="polite" className="muted small">
        {status}
      </p>
    </div>
  );
}

/** True when a voice that runs on this device is available (for the "local voices preferred" note). */
export const hasLocalVoice = () => pickVoice().info.local;
