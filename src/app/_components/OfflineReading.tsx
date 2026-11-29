"use client";

import { useEffect, useState } from "react";
import { downloadOfflineReading, offlineReadingCached, offlineReadingSize } from "@/ai/ocr";
import { C } from "../copy";
import { Button } from "../_ui/ui";

const mb = (b: number) => `${(b / 1_000_000).toFixed(1)} MB`;

/** Explicit, user-started download of the local OCR and PDF engines, with the measured size stated first. */
export function OfflineReading() {
  const [size, setSize] = useState<number | null>(null);
  const [state, setState] = useState<"idle" | "downloading" | "ready" | "failed">("idle");

  useEffect(() => {
    let alive = true;
    offlineReadingSize().then((s) => alive && setSize(s));
    offlineReadingCached().then((c) => alive && c && setState("ready"));
    return () => {
      alive = false;
    };
  }, []);

  if (state === "ready")
    return (
      <p role="status" className="muted small">
        {C.workspace.offlineReadingReady}
      </p>
    );
  return (
    <div className="stack-sm">
      <Button
        variant="quiet"
        disabled={state === "downloading"}
        onClick={async () => {
          setState("downloading");
          try {
            await downloadOfflineReading();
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
    </div>
  );
}
