"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type CapabilityReport, probeDeviceModel } from "@/ai/capability";
import { readConfig } from "@/ai/config";
import { firebaseHybridProvider, prepareDeviceModel } from "@/ai/firebase";
import { SAMPLES, sampleProvider, selectSample } from "@/ai/sample";
import type { InferencePreference } from "@/ai/types";
import { NOTICE_MAX } from "@/domain/notice";
import { type AnalysisResult, analyseNotice, describeForLog } from "@/workflow/analyse";
import { DisplaySettings } from "./DisplaySettings";
import { Results } from "./Results";

type Phase = "idle" | "preparing" | "analysing";
type Source = "live" | "sample";

export function AccessBridgeApp() {
  const config = useMemo(() => readConfig(), []);
  const liveReady = config.firebase !== null && config.appCheck.kind !== "none";

  const [notice, setNotice] = useState("");
  const [source, setSource] = useState<Source>("sample");
  const [sampleId, setSampleId] = useState<(typeof SAMPLES)[number]["id"]>("clean");
  const [preference, setPreference] = useState<InferencePreference>("prefer_on_device");
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [device, setDevice] = useState<CapabilityReport | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  // Real capability probe (no simulation). Defaults the source to live when configured.
  useEffect(() => {
    let alive = true;
    probeDeviceModel().then((d) => alive && setDevice(d));
    if (liveReady) setSource("live"); // eslint-disable-line react-hooks/set-state-in-effect
    return () => {
      alive = false;
    };
  }, [liveReady]);

  const announce = useCallback((m: string) => {
    setAnnouncement("");
    // re-set on next tick so identical messages are still announced
    setTimeout(() => setAnnouncement(m), 50);
  }, []);

  const loadSample = (id: (typeof SAMPLES)[number]["id"]) => {
    setSampleId(id);
    selectSample(id);
    setNotice(SAMPLES.find((s) => s.id === id)!.notice);
  };

  const prepare = async () => {
    setPhase("preparing");
    setProgress(0);
    announce("Preparing the on-device model. This can take several minutes the first time.");
    try {
      await prepareDeviceModel((f) => setProgress(f));
      setDevice(await probeDeviceModel());
      announce("The on-device model is ready.");
    } catch (e) {
      setDevice(await probeDeviceModel());
      announce(e instanceof Error ? e.message : "The on-device model could not be prepared.");
    } finally {
      setPhase("idle");
      setProgress(null);
    }
  };

  const analyse = async () => {
    if (source === "sample") selectSample(sampleId);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setResult(null);
    // The SDK silently falls back to the cloud if the device model was never initialised, so initialise it
    // here, inside the user's click, before analysing. (Failure is non-fatal: the origin badge then says "cloud".)
    if (
      source === "live" &&
      preference === "prefer_on_device" &&
      device &&
      ["available", "downloadable", "downloading"].includes(device.status)
    ) {
      setPhase("preparing");
      setProgress(0);
      announce("Preparing the on-device model. This can take several minutes the first time.");
      try {
        await prepareDeviceModel((f) => setProgress(f));
      } catch {
        /* analysis proceeds and reports where it actually ran */
      }
      setProgress(null);
    }
    setPhase("analysing");
    announce("Analysing your notice. Please wait.");
    const r = await analyseNotice(notice, source === "sample" ? sampleProvider : firebaseHybridProvider, {
      signal: ctrl.signal,
      preference,
    });
    abortRef.current = null;
    setPhase("idle");
    setResult(r);
    console.debug("[accessbridge]", describeForLog(r)); // metadata only: never the notice text
    if (r.ok) {
      announce(
        `Analysis complete. ${r.plan.counts.supported + r.plan.counts.needs_review} steps found. ${r.plan.statusReason}`,
      );
      setTimeout(() => resultsRef.current?.focus(), 80);
    } else {
      announce(`Analysis failed. ${r.message}`);
      setTimeout(() => errorRef.current?.focus(), 80);
    }
  };

  const cancel = () => abortRef.current?.abort();
  const busy = phase !== "idle";
  const tooLong = notice.length > NOTICE_MAX;

  return (
    <>
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

      <DisplaySettings />

      <section aria-labelledby="notice-h" className="card">
        <h2 id="notice-h" style={{ marginTop: 0 }}>1. Your notice</h2>
        <fieldset>
          <legend>How should this notice be analysed?</legend>
          <div className="field-row">
            <input id="src-live" type="radio" name="source" checked={source === "live"} onChange={() => setSource("live")} disabled={!liveReady} aria-describedby="src-live-help" />
            <label htmlFor="src-live">
              Live AI (Firebase AI Logic)
              <span id="src-live-help" className="help" style={{ display: "block" }}>
                {liveReady
                  ? "Uses Chrome's on-device model when this computer has it ready, otherwise Google's cloud AI. The result tells you which."
                  : `Not available in this deployment: AI service not configured (${config.missing.length ? "missing Firebase settings" : "App Check not configured"}).`}
              </span>
            </label>
          </div>
          <div className="field-row">
            <input id="src-sample" type="radio" name="source" checked={source === "sample"} onChange={() => setSource("sample")} aria-describedby="src-sample-help" />
            <label htmlFor="src-sample">
              Stored sample (no AI)
              <span id="src-sample-help" className="help" style={{ display: "block" }}>
                Replays a stored example so you can explore the checklist. It is clearly labelled and is not a live AI answer.
              </span>
            </label>
          </div>
        </fieldset>

        {source === "sample" && (
          <div style={{ marginTop: "1rem" }}>
            <label htmlFor="sample-pick" style={{ fontWeight: 700 }}>Choose a sample</label>
            <select id="sample-pick" value={sampleId} onChange={(e) => loadSample(e.target.value as typeof sampleId)}>
              {SAMPLES.map((s) => (
                <option key={s.id} value={s.id}>{s.title}</option>
              ))}
            </select>
            <button type="button" className="btn secondary" style={{ marginTop: "0.6rem" }} onClick={() => loadSample(sampleId)}>
              Load sample notice into the box
            </button>
          </div>
        )}

        {source === "live" && (
          <fieldset>
            <legend>Where should the AI run?</legend>
            <div className="field-row">
              <input id="pref-device" type="radio" name="pref" checked={preference === "prefer_on_device"} onChange={() => setPreference("prefer_on_device")} />
              <label htmlFor="pref-device">Prefer on this device (falls back to the cloud if the device model is not ready)</label>
            </div>
            <div className="field-row">
              <input id="pref-cloud" type="radio" name="pref" checked={preference === "cloud_only"} onChange={() => setPreference("cloud_only")} />
              <label htmlFor="pref-cloud">Cloud only (your notice text is sent to Google)</label>
            </div>
            <p className="help" id="device-status">
              <strong>On-device model: </strong>
              {device ? `${device.explanation} (${device.browser})` : "Checking this browser…"}
            </p>
            {device?.status === "downloadable" || device?.status === "downloading" ? (
              <button type="button" className="btn secondary" onClick={prepare} disabled={busy}>
                Prepare on-device model
              </button>
            ) : null}
            {phase === "preparing" && (
              <p>
                <label htmlFor="dl">Downloading on-device model</label>
                <progress id="dl" className="meter" max={1} value={progress ?? 0} />
              </p>
            )}
          </fieldset>
        )}

        <div style={{ marginTop: "1rem" }}>
          <label htmlFor="notice" style={{ fontWeight: 700 }}>Notice text</label>
          <p id="notice-help" className="help" style={{ margin: "0.2rem 0" }}>
            Paste plain text (up to {NOTICE_MAX.toLocaleString()} characters). Do not paste passwords or personal ID numbers.
          </p>
          <textarea
            id="notice"
            value={notice}
            onChange={(e) => setNotice(e.target.value)}
            aria-describedby="notice-help notice-count"
            aria-invalid={tooLong}
            spellCheck={false}
          />
          <p id="notice-count" className="help" style={{ margin: "0.2rem 0" }}>
            {notice.length.toLocaleString()} of {NOTICE_MAX.toLocaleString()} characters
          </p>
        </div>

        <div className="toolbar" style={{ marginTop: "0.8rem" }}>
          <button type="button" className="btn" onClick={analyse} disabled={busy || notice.trim() === ""}>
            {phase === "analysing" ? "Analysing…" : "Analyse notice"}
          </button>
          {phase === "analysing" && (
            <button type="button" className="btn secondary" onClick={cancel}>
              Cancel
            </button>
          )}
        </div>
      </section>

      {result && !result.ok && (
        <div ref={errorRef} tabIndex={-1} role="alert" className="banner bad">
          <h2>The notice could not be turned into a checklist</h2>
          <p>{result.message}</p>
          {process.env.NODE_ENV !== "production" && result.diagnostic && (
            <p className="help" style={{ color: "inherit" }}>
              Development builds only, technical detail (redacted): {result.diagnostic}
            </p>
          )}
          <p className="help" style={{ color: "inherit" }}>
            No checklist is shown. You can edit the notice and try again, or switch to the stored sample.
          </p>
        </div>
      )}

      {result?.ok && <Results ref={resultsRef} result={result} />}

    </>
  );
}
