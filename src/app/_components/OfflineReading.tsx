"use client";

import { useEffect, useState } from "react";
import { C } from "../copy";
import { Button } from "../_ui/ui";

const mb = (b: number) => `${(b / 1_000_000).toFixed(1)} MB`;
// The OCR module is loaded only when used, so the landing page's Display menu stays light.
const ocr = () => import("@/ai/ocr");

/** Display menu section: explicit, user-started download of the local OCR and PDF engines, measured size first. */
export function OfflineReading() {
  const [size, setSize] = useState<number | null>(null);
  const [state, setState] = useState<"idle" | "downloading" | "ready" | "failed">("idle");

  useEffect(() => {
    let alive = true;
    ocr().then(async (m) => {
      const [s, cached] = await Promise.all([m.offlineReadingSize(), m.offlineReadingCached()]);
      if (!alive) return;
      setSize(s);
      if (cached) setState("ready");
    });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="stack-sm">
      <p className="label">{C.workspace.offlineReadingTitle}</p>
      {state === "ready" ? (
        <p role="status" className="muted small">
          {C.workspace.offlineReadingReady}
        </p>
      ) : (
        <>
          <Button
            variant="secondary"
            disabled={state === "downloading"}
            onClick={async () => {
              setState("downloading");
              try {
                await (await ocr()).downloadOfflineReading();
                setState("ready");
              } catch {
                setState("failed");
              }
            }}
          >
            {C.workspace.offlineReading(size ? mb(size) : null)}
          </Button>
          <p role="status" className="muted small">
            {state === "failed" ? C.workspace.offlineReadingFailed : C.workspace.offlineReadingHelp}
          </p>
        </>
      )}
    </div>
  );
}

/** Photo/PDF tabs: at most one quiet line, and only when offline reading is not downloaded yet. */
export function OfflineHint() {
  const [cached, setCached] = useState(true);
  useEffect(() => {
    let alive = true;
    ocr().then((m) => m.offlineReadingCached().then((c) => alive && setCached(c)));
    return () => {
      alive = false;
    };
  }, []);
  return cached ? null : <p className="muted small">{C.workspace.offlineHint}</p>;
}
