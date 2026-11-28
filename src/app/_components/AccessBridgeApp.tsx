"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type CapabilityReport, probeDeviceModel } from "@/ai/capability";
import { readConfig } from "@/ai/config";
import { prepareDeviceModel, preloadSdk, providerFor } from "@/ai/firebase";
import { SAMPLES, sampleProvider, selectSample } from "@/ai/sample";
import { DEFAULT_CHUNK_CAP } from "@/core/chunk";
import { NOTICE_MAX } from "@/core/notice";
import { DISCLOSURE_TEXT, type Processing, type SdkMode, recoveryFor, route } from "@/core/router";
import { type AnalysisOk, type AnalysisResult, analyseNotice, describeForLog, gapSummary, recheckGaps } from "@/workflow/analyse";
import { DisplaySettings } from "./DisplaySettings";
import { Results } from "./Results";

type Phase = "idle" | "preparing" | "analysing";
type Source = "live" | "sample";
type Pending =
  | { kind: "confirm_cloud"; reason: string }
  | { kind: "offer_cloud"; reason: string }
  | { kind: "offer_device"; reason: string };

const usesDevice = (m: SdkMode) => m !== "only_in_cloud";

function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

export function AccessBridgeApp() {
  const config = useMemo(() => readConfig(), []);
  const liveReady = config.firebase !== null && config.appCheck.kind !== "none";
  const online = useOnline();

  const [notice, setNotice] = useState("");
  const [source, setSource] = useState<Source>("sample");
  const [sampleId, setSampleId] = useState<(typeof SAMPLES)[number]["id"]>("clean");
  const [processing, setProcessing] = useState<Processing>("auto");
  const [cloudConsent, setCloudConsent] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [chunkProgress, setChunkProgress] = useState<string | null>(null);
  const [device, setDevice] = useState<CapabilityReport | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [recheckError, setRecheckError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const pendingRef = useRef<HTMLDivElement>(null);

  // Real capability probe (no simulation). Defaults the source to live when configured, and fetches the SDK code
  // ahead of time (nothing is sent) so on-device analysis still works if the connection drops later.
  useEffect(() => {
    let alive = true;
    probeDeviceModel().then((d) => alive && setDevice(d));
    if (liveReady) {
      setSource("live"); // eslint-disable-line react-hooks/set-state-in-effect
      preloadSdk();
    }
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

  const routeNow = route({ input: "text", processing, device: device?.status ?? null, online, cloudConsent });

  const finish = (r: AnalysisResult, mode: SdkMode | null) => {
    abortRef.current = null;
    setPhase("idle");
    setChunkProgress(null);
    setResult(r);
    console.debug("[accessbridge]", describeForLog(r)); // metadata only: never the notice text
    if (r.ok) {
      announce(`Analysis complete. ${r.plan.counts.supported + r.plan.counts.needs_review} steps found. ${r.plan.statusReason}`);
      setTimeout(() => resultsRef.current?.focus(), 80);
      return;
    }
    const rec = mode ? recoveryFor(r.code, { sdkMode: mode, device: device?.status ?? null, online: navigator.onLine }) : null;
    if (rec) {
      setPending(rec);
      announce(`Analysis failed. ${r.message} ${rec.reason} ${rec.kind === "offer_device" ? "Run on this device?" : "You can send it to the cloud instead."}`);
      setTimeout(() => pendingRef.current?.focus(), 80);
    } else {
      announce(`Analysis failed. ${r.message}`);
      setTimeout(() => errorRef.current?.focus(), 80);
    }
  };

  const runWith = async (mode: SdkMode, chunked: boolean) => {
    setPending(null);
    setRecheckError(null);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setResult(null);
    if (usesDevice(mode) && device && ["available", "downloadable", "downloading"].includes(device.status)) {
      // Must run inside the user's click. The SDK needs the device model initialised before it will use it.
      setPhase("preparing");
      setProgress(0);
      announce("Preparing the on-device model. This can take several minutes the first time.");
      try {
        await prepareDeviceModel((f) => setProgress(f), mode);
      } catch {
        /* the run below reports what actually happened */
      }
      setProgress(null);
    }
    setPhase("analysing");
    announce(usesDevice(mode) ? "Analysing your notice on this device. Please wait." : "Analysing your notice in the cloud. Please wait.");
    const r = await analyseNotice(
      notice,
      providerFor(mode),
      {
        signal: ctrl.signal,
        preference: mode === "only_in_cloud" ? "cloud_only" : "prefer_on_device",
        onChunk: (done, total) => {
          if (total > 1 && done < total) {
            const m = `Analysed part ${done} of ${total}.`;
            setChunkProgress(m);
            announce(m);
          }
        },
      },
      chunked ? DEFAULT_CHUNK_CAP : undefined,
    );
    finish(r, mode);
  };

  const analyse = async () => {
    setPending(null);
    if (source === "sample") {
      selectSample(sampleId);
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setResult(null);
      setPhase("analysing");
      announce("Analysing your notice. Please wait.");
      finish(await analyseNotice(notice, sampleProvider, { signal: ctrl.signal, preference: "prefer_on_device" }), null);
      return;
    }
    const r = routeNow;
    if (r.kind === "run") return runWith(r.sdkMode, r.chunked);
    if (r.kind === "blocked") {
      setResult({ ok: false, stage: "input", code: "ROUTE_BLOCKED", message: r.reason });
      announce(`Analysis not started. ${r.reason}`);
      setTimeout(() => errorRef.current?.focus(), 80);
      return;
    }
    setResult(null);
    setPending(r);
    announce(r.kind === "offer_device" ? `${r.reason} Run on this device?` : `${r.reason} ${DISCLOSURE_TEXT.sent_to_cloud} Send it?`);
    setTimeout(() => pendingRef.current?.focus(), 80);
  };

  const recheck = async (prev: AnalysisOk) => {
    setRecheckError(null);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setPhase("analysing");
    announce("Re-checking the missing items in the cloud. Please wait.");
    const r = await recheckGaps(prev, providerFor("only_in_cloud"), { signal: ctrl.signal, preference: "cloud_only" });
    abortRef.current = null;
    setPhase("idle");
    if (r.ok) {
      setResult(r);
      announce(`Re-check complete. ${r.plan.counts.supported + r.plan.counts.needs_review} steps. ${r.plan.statusReason}`);
      setTimeout(() => resultsRef.current?.focus(), 80);
    } else {
      setRecheckError(r.message);
      announce(`Re-check failed. ${r.message} Your earlier checklist is unchanged.`);
    }
  };

  const cancel = () => abortRef.current?.abort();
  const busy = phase !== "idle";
  const tooLong = notice.length > NOTICE_MAX;

  // Offered only after an on-device run: re-sending a cloud result's gaps to the cloud adds nothing new.
  const gaps = result?.ok && source === "live" && result.runs.some((r) => r.origin === "on_device") ? gapSummary(result) : null;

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
                  ? "Uses Chrome's on-device model when this computer has it ready. Nothing goes to the cloud unless you agree. The result tells you where each step was produced."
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
              <input id="proc-auto" type="radio" name="proc" checked={processing === "auto"} onChange={() => setProcessing("auto")} />
              <label htmlFor="proc-auto">Auto: on this device first</label>
            </div>
            <div className="field-row">
              <input id="proc-device" type="radio" name="proc" checked={processing === "device"} onChange={() => setProcessing("device")} />
              <label htmlFor="proc-device">On this device only</label>
            </div>
            <div className="field-row">
              <input id="proc-cloud" type="radio" name="proc" checked={processing === "cloud"} onChange={() => setProcessing("cloud")} />
              <label htmlFor="proc-cloud">Cloud only (your notice text is sent to Google)</label>
            </div>
            {processing === "auto" && (
              <div className="field-row">
                <input id="cloud-consent" type="checkbox" checked={cloudConsent} onChange={(e) => setCloudConsent(e.target.checked)} />
                <label htmlFor="cloud-consent">If this device cannot do it, send my notice to Google&apos;s cloud without asking again</label>
              </div>
            )}
            <p className="help" id="device-status">
              <strong>On-device model: </strong>
              {device ? `${device.explanation} (${device.browser})` : "Checking this browser…"}
              {!online && <> <strong>You appear to be offline.</strong></>}
            </p>
            <div className={`banner ${routeNow.kind === "run" && routeNow.disclosure === "stays_on_device" ? "info" : "warn"}`} role="region" aria-label="What will happen to your notice" id="route-preview">
              <p style={{ margin: 0 }}>
                <strong>What will happen: </strong>
                {routeNow.reason}{" "}
                {routeNow.kind === "run" && DISCLOSURE_TEXT[routeNow.disclosure]}
                {routeNow.kind === "confirm_cloud" && "You will be asked before anything is sent to the cloud."}
              </p>
            </div>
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
        {chunkProgress && phase === "analysing" && <p className="help">{chunkProgress}</p>}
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

      {pending && (
        <div ref={pendingRef} tabIndex={-1} className="banner warn" role="region" aria-labelledby="pending-h">
          <h2 id="pending-h">
            {pending.kind === "offer_device" ? "Run on this device?" : "Send your notice to the cloud?"}
          </h2>
          <p>
            {pending.reason}{" "}
            {pending.kind === "offer_device"
              ? "Your notice stays on this device; nothing is sent to Google's servers."
              : DISCLOSURE_TEXT.sent_to_cloud}
          </p>
          <div className="toolbar">
            {pending.kind === "offer_device" ? (
              <button type="button" className="btn" onClick={() => runWith("only_on_device", true)}>
                Run on this device
              </button>
            ) : (
              <button type="button" className="btn" onClick={() => runWith("only_in_cloud", false)} disabled={!online}>
                Send to Google&apos;s cloud and analyse
              </button>
            )}
            <button type="button" className="btn secondary" onClick={() => { setPending(null); announce("Nothing was sent."); }}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {result?.ok && (
        <Results
          ref={resultsRef}
          result={result}
          recheck={
            gaps && gaps.chunks > 0 ? (
              <div className="card" role="region" aria-labelledby="recheck-h">
                <h3 id="recheck-h" style={{ marginTop: 0 }}>Re-check missing items in the cloud</h3>
                <p>
                  This sends only the {gaps.chunks === 1 ? "part" : `${gaps.chunks} parts`} of your notice with possible gaps (
                  {gaps.characters.toLocaleString()} of {result.notice.length.toLocaleString()} characters) to Google&apos;s cloud AI
                  service. The rest of your notice is not sent. Every new step is checked against your notice the same way.
                </p>
                <button type="button" className="btn secondary" onClick={() => recheck(result)} disabled={busy || !online}>
                  Re-check {gaps.chunks === 1 ? "1 part" : `${gaps.chunks} parts`} in the cloud
                </button>
                {!online && <p className="help">You appear to be offline, so the re-check is unavailable.</p>}
                {recheckError && <p role="alert">Re-check failed: {recheckError} Your checklist below is unchanged.</p>}
              </div>
            ) : null
          }
        />
      )}
    </>
  );
}
