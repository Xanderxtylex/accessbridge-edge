"use client";

import { useEffect, useState } from "react";
import { downloadOfflineReading, offlineReadingCached, offlineReadingSize } from "@/ai/ocr";

const mb = (b: number) => `${(b / 1_000_000).toFixed(1)} MB`;

/** Explicit, user-started download of the local OCR and PDF engines, with the size stated first. */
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

  const go = async () => {
    setState("downloading");
    try {
      await downloadOfflineReading();
      setState("ready");
    } catch {
      setState("failed");
    }
  };

  return (
    <div className="field-row" style={{ marginTop: "0.6rem" }}>
      {state === "ready" ? (
        <p role="status" className="help" style={{ margin: 0 }}>
          Offline reading is ready: images and PDFs can be read on this device with no connection.
        </p>
      ) : (
        <>
          <button type="button" className="btn secondary" onClick={go} disabled={state === "downloading"}>
            {state === "downloading" ? "Downloading offline reading…" : `Download offline reading${size ? ` (${mb(size)})` : ""}`}
          </button>
          <span className="help" role="status">
            {state === "failed"
              ? " The download did not finish. Check your connection and try again."
              : " Optional. Lets this device read images and PDFs with no connection. Otherwise the reader downloads the first time you use it."}
          </span>
        </>
      )}
    </div>
  );
}
