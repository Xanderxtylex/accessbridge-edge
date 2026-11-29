"use client";

import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type CapabilityReport, probeDeviceImageInput, probeDeviceModel } from "@/ai/capability";
import { readConfig } from "@/ai/config";
import { prepareDeviceModel, preloadSdk, providerFor, transcribeMedia } from "@/ai/firebase";
import { recognise } from "@/ai/ocr";
import { readPdf } from "@/ai/pdf";
import { type QueuedItem, clearQueue, enqueue, listQueued, removeQueued } from "@/ai/queue";
import { SAMPLES, sampleProvider, selectSample } from "@/ai/sample";
import type { FactSheet } from "@/core/facts";
import { NOTICE_MAX } from "@/core/notice";
import { DISCLOSURE_TEXT, type Processing, type SdkMode, recoveryFor, route, routeMedia } from "@/core/router";
import type { AnalysisOk, AnalysisResult } from "@/workflow/analyse";
import { DEFAULT_DEVICE_METHOD, type DeviceMethod } from "@/core/sentence-prompt";
import { DisplaySettings } from "./DisplaySettings";
import { type InputTab, InputPanel } from "./InputPanel";
import { OfflineReading } from "./OfflineReading";
import { speak, stopSpeaking } from "./speech";

// Performance budget (docs/submission/evidence): the analysis pipeline (verifier, zod, workflow) and the result
// views load only when the user first analyses a notice, not with the first screen.
type Workflow = typeof import("@/workflow/analyse");
let workflowP: Promise<Workflow> | null = null;
let workflow: Workflow | null = null;
const loadWorkflow = () => (workflowP ??= import("@/workflow/analyse").then((m) => (workflow = m)));
/** Move focus to an element that may still be loading (lazy views): retry each frame for up to 5 s. */
function focusWhenReady(ref: { current: HTMLElement | null }, deadline = Date.now() + 5000) {
  setTimeout(function tryFocus() {
    if (ref.current) ref.current.focus();
    else if (Date.now() < deadline) requestAnimationFrame(tryFocus);
  }, 80);
}
const Results = lazy(() => import("./Results").then((m) => ({ default: m.Results })));
const BasicMode = lazy(() => import("./BasicMode").then((m) => ({ default: m.BasicMode })));

type Phase = "idle" | "preparing" | "analysing" | "reading";
type Source = "live" | "sample";
type Pending =
  | { kind: "confirm_cloud"; reason: string }
  | { kind: "offer_cloud"; reason: string }
  | { kind: "offer_device"; reason: string }
  | { kind: "confirm_cloud_media"; reason: string; media: Blob; name: string }
  | { kind: "queue_media"; reason: string; media: Blob; name: string };

/** Where the text in the box came from, shown above it. */
interface TextOrigin {
  label: string;
  note: string;
  /** Cloud transcription offer for an image read by local OCR. */
  cloudOffer?: { media: Blob; name: string };
}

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
  const [tab, setTab] = useState<InputTab>("text");
  const [textOrigin, setTextOrigin] = useState<TextOrigin | null>(null);
  const [source, setSource] = useState<Source>("sample");
  const [sampleId, setSampleId] = useState<(typeof SAMPLES)[number]["id"]>("clean");
  const [processing, setProcessing] = useState<Processing>("auto");
  const [deviceMethod, setDeviceMethod] = useState<Exclude<DeviceMethod, "single">>(DEFAULT_DEVICE_METHOD);
  const [cloudConsent, setCloudConsent] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [chunkProgress, setChunkProgress] = useState<string | null>(null);
  const [device, setDevice] = useState<CapabilityReport | null>(null);
  const [deviceImage, setDeviceImage] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [basic, setBasic] = useState<{ sheet: FactSheet; notice: string; reason: string } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [queue, setQueue] = useState<QueuedItem[]>([]);
  const [recheckError, setRecheckError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const basicRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const pendingRef = useRef<HTMLDivElement>(null);
  const originRef = useRef<HTMLDivElement>(null);

  const refreshQueue = useCallback(() => {
    listQueued().then(setQueue, () => setQueue([]));
  }, []);

  // Real capability probes (no simulation). The SDK and the OCR engine are fetched ahead of time (nothing is sent)
  // so on-device analysis and local OCR still work if the connection drops later.
  useEffect(() => {
    let alive = true;
    probeDeviceModel().then((d) => alive && setDevice(d));
    probeDeviceImageInput().then((b) => alive && setDeviceImage(b));
    refreshQueue();
    if (liveReady) {
      setSource("live"); // eslint-disable-line react-hooks/set-state-in-effect
      preloadSdk();
    }
    // The OCR and PDF engines are NOT fetched here: only when the user picks an image or PDF, or asks for offline reading.
    // The analysis code and result views (small) are fetched once the page is idle, so the service worker has them
    // for offline analysis and Basic mode; they are not part of the first screen's blocking JS.
    const warm = () =>
      void Promise.all([loadWorkflow(), import("./Results"), import("./BasicMode"), import("@/core/facts")])
        .then(() => (document.documentElement.dataset.analysisCached = "1"))
        .catch(() => {});
    const idle = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const warmTimer = setTimeout(() => (idle ? idle(warm, { timeout: 5000 }) : warm()), 1500);
    return () => {
      alive = false;
      clearTimeout(warmTimer);
    };
  }, [liveReady, refreshQueue]);

  const announce = useCallback((m: string) => {
    setAnnouncement("");
    // re-set on next tick so identical messages are still announced
    setTimeout(() => setAnnouncement(m), 50);
  }, []);

  const loadSample = (id: (typeof SAMPLES)[number]["id"]) => {
    setSampleId(id);
    selectSample(id);
    setNotice(SAMPLES.find((s) => s.id === id)!.notice);
    setTextOrigin(null);
  };

  const prepare = async () => {
    setPhase("preparing");
    setProgress(0);
    announce("Preparing the on-device model. This can take several minutes the first time.");
    try {
      await prepareDeviceModel((f) => setProgress(f));
      setDevice(await probeDeviceModel());
      setDeviceImage(await probeDeviceImageInput());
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

  const showBasic = async (text: string, reason: string) => {
    setResult(null);
    setPending(null);
    const { extractFacts } = await import("@/core/facts");
    setBasic({ sheet: extractFacts(text), notice: text, reason });
    announce(`Basic mode: key facts found by code, no AI steps. ${reason}`);
    focusWhenReady(basicRef);
  };

  const finish = (r: AnalysisResult, mode: SdkMode | null) => {
    abortRef.current = null;
    setPhase("idle");
    setChunkProgress(null);
    setResult(r);
    console.debug("[accessbridge]", workflow?.describeForLog(r)); // metadata only: never the notice text
    if (r.ok) {
      announce(`Analysis complete. ${r.plan.counts.supported + r.plan.counts.needs_review} steps found. ${r.plan.statusReason}`);
      focusWhenReady(resultsRef);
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
    setBasic(null);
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
        await prepareDeviceModel((f) => setProgress(f), mode, chunked && deviceMethod === "sentence" ? "sentence" : "plan");
      } catch {
        /* the run below reports what actually happened */
      }
      setProgress(null);
    }
    setPhase("analysing");
    announce(usesDevice(mode) ? "Analysing your notice on this device. Please wait." : "Analysing your notice in the cloud. Please wait.");
    const { analyseWithMethod } = await loadWorkflow();
    const r = await analyseWithMethod(
      notice,
      providerFor(mode),
      {
        signal: ctrl.signal,
        preference: mode === "only_in_cloud" ? "cloud_only" : "prefer_on_device",
        onChunk: (done, total) => {
          if (total > 1 && done < total) {
            const m = chunked && deviceMethod === "sentence" ? `Checked sentence ${done} of ${total}.` : `Analysed part ${done} of ${total}.`;
            setChunkProgress(m);
            announce(m);
          }
        },
      },
      chunked ? deviceMethod : "single",
    );
    finish(r, mode);
  };

  const analyse = async () => {
    setPending(null);
    setBasic(null);
    if (source === "sample") {
      selectSample(sampleId);
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setResult(null);
      setPhase("analysing");
      announce("Analysing your notice. Please wait.");
      const { analyseNotice } = await loadWorkflow();
      finish(await analyseNotice(notice, sampleProvider, { signal: ctrl.signal, preference: "prefer_on_device" }), null);
      return;
    }
    const r = routeNow;
    if (r.kind === "run") return runWith(r.sdkMode, r.chunked);
    if (r.kind === "blocked") {
      // Offline and no on-device model: basic mode still works on this device.
      if (!online && device?.status !== "available") return showBasic(notice, "You're offline and this device has no on-device AI model.");
      setResult({ ok: false, stage: "input", code: "ROUTE_BLOCKED", message: r.reason });
      announce(`Analysis not started. ${r.reason}`);
      setTimeout(() => errorRef.current?.focus(), 80);
      return;
    }
    setResult(null);
    setPending(r);
    announce(r.kind === "offer_device" ? `${r.reason} Run on this device?` : `${r.reason} ${DISCLOSURE_TEXT.sent_to_cloud} Send it, or use basic mode on this device?`);
    setTimeout(() => pendingRef.current?.focus(), 80);
  };

  /* ---------------- media: step 1 turns the file into text ---------------- */

  const applyText = (text: string, origin: TextOrigin) => {
    setNotice(text.slice(0, NOTICE_MAX));
    setTextOrigin(origin);
    setTab("text");
    setPhase("idle");
    setProgress(null);
    const empty = text.trim() === "";
    announce(
      empty
        ? `${origin.label} No text was found.`
        : `${origin.label} The text is now in the notice box. ${origin.note} You can listen to it, edit it, then choose Analyse notice.`,
    );
    setTimeout(() => originRef.current?.focus(), 80);
  };

  const transcribeImage = async (img: Blob, name: string, forceCloud = false) => {
    const r = forceCloud
      ? ({ kind: "cloud", sdkMode: "only_in_cloud", reason: "You asked for cloud transcription." } as const)
      : routeMedia({ media: "image", processing, device: device?.status ?? null, deviceImageInput: deviceImage, online, cloudConsent });
    setPhase("reading");
    setResult(null);
    setBasic(null);
    setPending(null);
    try {
      if (r.kind === "device_model") {
        announce("Reading the image with this device's AI model.");
        await prepareDeviceModel(() => {}, "only_on_device", "transcribe").catch(() => {});
        const t = await transcribeMedia(img, "only_on_device", new AbortController().signal);
        return applyText(t.text, {
          label: `Text read from “${name}” by this device's AI model (${t.origin === "on_device" ? "on this device" : "in the cloud"}).`,
          note: "How well the image was read is not checked by code: listen to it or read it before relying on it.",
        });
      }
      if (r.kind === "cloud") {
        announce("Sending the image to Google's cloud to read the text.");
        const t = await transcribeMedia(img, "only_in_cloud", new AbortController().signal);
        return applyText(t.text, {
          label: `Text read from “${name}” in the cloud (the image was sent to Google's cloud AI service).`,
          note: "How well the image was read is not checked by code: listen to it or read it before relying on it.",
        });
      }
      if (r.kind === "local_ocr") {
        announce("Reading the text in the image on this device.");
        const o = await recognise(img, (p) => setProgress(p));
        return applyText(o.text, {
          label: `Text read from “${name}” on this device by local text recognition (confidence hint ${o.confidence} of 100).`,
          note: "How well the image was read is not checked by code: listen to it or read it before relying on it. The image did not leave this device.",
          cloudOffer: r.cloudOffer && liveReady ? { media: img, name } : undefined,
        });
      }
    } catch (e) {
      setPhase("idle");
      setProgress(null);
      const message = e instanceof Error && "userMessage" in e ? String((e as { userMessage: string }).userMessage) : "The image could not be read.";
      setResult({ ok: false, stage: "input", code: "READ_FAILED", message });
      announce(message);
      setTimeout(() => errorRef.current?.focus(), 80);
    }
  };

  const transcribeAudio = async (audio: Blob, name: string) => {
    setPhase("reading");
    setPending(null);
    try {
      announce("Sending the voice note to Google's cloud to turn it into text.");
      const t = await transcribeMedia(audio, "only_in_cloud", new AbortController().signal);
      applyText(t.text, {
        label: `Text from the voice note “${name}”, transcribed in the cloud (the audio was sent to Google's cloud AI service).`,
        note: "How well the speech was transcribed is not checked by code: listen to it or read it before relying on it.",
      });
    } catch (e) {
      setPhase("idle");
      const message = e instanceof Error && "userMessage" in e ? String((e as { userMessage: string }).userMessage) : "The voice note could not be transcribed.";
      setResult({ ok: false, stage: "input", code: "READ_FAILED", message });
      announce(message);
    }
  };

  /** Judge story: a synthetic flyer image goes through exactly the same image path as a user's photo. */
  const tryFlyer = async () => {
    try {
      const blob = await (await fetch("/samples/lagoon-city-registration-flyer.png")).blob();
      setTab("image");
      await onFile("image", blob, "sample WhatsApp flyer (synthetic)");
    } catch {
      announce("The sample flyer could not be loaded.");
    }
  };

  const onFile = async (kind: "image" | "pdf" | "audio", file: Blob, name: string) => {
    setResult(null);
    setBasic(null);
    if (kind === "image") return transcribeImage(file, name);
    if (kind === "audio") {
      const r = routeMedia({ media: "audio", processing, device: device?.status ?? null, deviceImageInput: deviceImage, online, cloudConsent });
      if (r.kind === "cloud") return transcribeAudio(file, name);
      if (r.kind === "blocked") {
        setResult({ ok: false, stage: "input", code: "ROUTE_BLOCKED", message: r.reason });
        announce(r.reason);
        return;
      }
      setPending({ kind: r.kind === "queue" ? "queue_media" : "confirm_cloud_media", reason: r.reason, media: file, name });
      announce(`${r.reason} ${r.kind === "queue" ? "Save it on this device to send later?" : "Send it to Google's cloud?"}`);
      setTimeout(() => pendingRef.current?.focus(), 80);
      return;
    }
    // PDF: text layer read on this device; scanned pages go through the image path.
    setPhase("reading");
    announce("Reading the PDF on this device.");
    try {
      const pdf = await readPdf(file);
      const scanned = pdf.pages.filter((p) => p.image);
      if (scanned.length === 0) {
        return applyText(pdf.pages.map((p) => p.text).join("\n\n"), {
          label: `Text read from the PDF “${name}” on this device (${pdf.pages.length} page(s)${pdf.truncated ? ` of ${pdf.totalPages}; only the first ${pdf.pages.length} were read` : ""}).`,
          note: "The PDF did not leave this device.",
        });
      }
      const parts: string[] = [];
      for (const p of pdf.pages) {
        if (!p.image) {
          parts.push(p.text);
          continue;
        }
        announce(`Reading scanned page ${p.page} on this device.`);
        const o = await recognise(p.image, (x) => setProgress(x));
        parts.push(o.text);
      }
      applyText(parts.join("\n\n"), {
        label: `Text read from the PDF “${name}” on this device; ${scanned.length} scanned page(s) were read by local text recognition.`,
        note: "How well scanned pages were read is not checked by code: listen to it or read it before relying on it. The PDF did not leave this device.",
      });
    } catch {
      setPhase("idle");
      setResult({ ok: false, stage: "input", code: "READ_FAILED", message: "The PDF could not be read on this device." });
      announce("The PDF could not be read on this device.");
    }
  };

  // Web Share Target: a file or text shared from another app (Android) was stored locally by the service worker.
  useEffect(() => {
    if (!new URLSearchParams(location.search).has("shared") || !("caches" in window)) return;
    history.replaceState(null, "", "/");
    (async () => {
      const cache = await caches.open("ab-edge-shared");
      const file = await cache.match("/shared/file");
      const text = await cache.match("/shared/text");
      await Promise.all((await cache.keys()).map((k) => cache.delete(k)));
      if (text) {
        setNotice((await text.text()).slice(0, NOTICE_MAX));
        setTextOrigin({ label: "Text shared from another app.", note: "Nothing has been sent anywhere." });
        announce("Text shared from another app is in the notice box.");
      } else if (file) {
        const blob = await file.blob();
        const name = decodeURIComponent(file.headers.get("x-name") ?? "shared file");
        if (blob.type === "application/pdf") onFile("pdf", blob, name);
        else if (blob.type.startsWith("image/")) onFile("image", blob, name);
        else if (blob.type.startsWith("text/")) setNotice((await blob.text()).slice(0, NOTICE_MAX));
      } else announce("Nothing was received from the share.");
    })();
    // run once on load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------------- offline queue ---------------- */

  const saveForLater = async (item: Omit<QueuedItem, "id" | "createdAt">) => {
    await enqueue(item);
    refreshQueue();
    setPending(null);
    announce("Saved on this device with the status Waiting for connection. You will be asked again before anything is sent.");
  };

  const sendQueued = async (q: QueuedItem) => {
    await removeQueued(q.id);
    refreshQueue();
    if (q.kind === "audio") return transcribeAudio(q.payload as Blob, q.label);
    setNotice(q.payload as string);
    setTab("text");
    setTextOrigin({ label: `Saved notice “${q.label}”, sent to the cloud with your permission.`, note: "" });
    await runWith("only_in_cloud", false);
  };

  const recheck = async (prev: AnalysisOk) => {
    setRecheckError(null);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setPhase("analysing");
    announce("Re-checking the missing items in the cloud. Please wait.");
    const { recheckGaps } = await loadWorkflow();
    const r = await recheckGaps(prev, providerFor("only_in_cloud"), { signal: ctrl.signal, preference: "cloud_only" });
    abortRef.current = null;
    setPhase("idle");
    if (r.ok) {
      setResult(r);
      announce(`Re-check complete. ${r.plan.counts.supported + r.plan.counts.needs_review} steps. ${r.plan.statusReason}`);
      focusWhenReady(resultsRef);
    } else {
      setRecheckError(r.message);
      announce(`Re-check failed. ${r.message} Your earlier checklist is unchanged.`);
    }
  };

  const cancel = () => abortRef.current?.abort();
  const busy = phase !== "idle";
  const tooLong = notice.length > NOTICE_MAX;

  // Offered only after an on-device run: re-sending a cloud result's gaps to the cloud adds nothing new.
  const gaps = result?.ok && source === "live" && result.runs.some((r) => r.origin === "on_device") && workflow ? workflow.gapSummary(result) : null;

  const textPanel = (
    <>
      {source === "sample" && (
        <div style={{ marginBottom: "1rem" }}>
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
      {textOrigin && (
        <div ref={originRef} tabIndex={-1} className="banner info" role="region" aria-label="Where this text came from">
          <p style={{ margin: 0 }}>
            <strong>{textOrigin.label}</strong> {textOrigin.note}
          </p>
          <div className="toolbar" style={{ marginTop: "0.5rem" }}>
            <button type="button" className="btn secondary" onClick={() => speak(notice.split(/\n+/).filter(Boolean))} disabled={!notice.trim()}>
              Read the text aloud
            </button>
            <button type="button" className="btn secondary" onClick={() => stopSpeaking()}>
              Stop reading
            </button>
            {textOrigin.cloudOffer && online && (
              <button type="button" className="btn secondary" onClick={() => transcribeImage(textOrigin.cloudOffer!.media, textOrigin.cloudOffer!.name, true)} disabled={busy}>
                Read it again in the cloud (sends the image to Google)
              </button>
            )}
          </div>
        </div>
      )}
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
    </>
  );

  return (
    <>
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

      {!online && (
        <div className="banner warn" role="region" aria-label="Offline status">
          <p style={{ margin: 0 }}>
            <strong>You&apos;re offline.</strong>{" "}
            {device?.status === "available"
              ? "This device's AI model can still make checklists. Images and PDFs are read on this device."
              : "Basic mode still works: images and PDFs are read on this device and key facts are found by code. Nothing is sent until you are online and agree."}
          </p>
        </div>
      )}

      <DisplaySettings />

      <section aria-labelledby="notice-h" className="card">
        <h2 id="notice-h" style={{ marginTop: 0 }}>1. Your notice</h2>
        <div className="toolbar" style={{ marginBottom: "0.8rem" }}>
          <button type="button" className="btn secondary" onClick={tryFlyer} disabled={busy}>
            Try a sample WhatsApp flyer
          </button>
          <span className="help"> A synthetic flyer image (Lagoon City University is fictional), read the same way as your own photo.</span>
        </div>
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
            {processing !== "cloud" && (
              <div className="field-row stack">
                <label htmlFor="device-method">On-device method</label>
                <select id="device-method" value={deviceMethod} onChange={(e) => setDeviceMethod(e.target.value as "sentence" | "chunk")}>
                  <option value="sentence">Sentence by sentence</option>
                  <option value="chunk">In parts</option>
                </select>
              </div>
            )}
            {processing === "auto" && (
              <div className="field-row">
                <input id="cloud-consent" type="checkbox" checked={cloudConsent} onChange={(e) => setCloudConsent(e.target.checked)} />
                <label htmlFor="cloud-consent">If this device cannot do it, send my notice to Google&apos;s cloud without asking again</label>
              </div>
            )}
            <p className="help" id="device-status">
              <strong>On-device model: </strong>
              {device ? `${device.explanation} (${device.browser})` : "Checking this browser…"}
              {device?.status === "available" && (deviceImage ? " It can also read images." : " It cannot read images here, so images are read by local text recognition.")}
              {!online && <> <strong>You appear to be offline.</strong></>}
            </p>
            <div className={`banner ${routeNow.kind === "run" && routeNow.disclosure === "stays_on_device" ? "info" : "warn"}`} role="region" aria-label="What will happen to your notice" id="route-preview">
              <p style={{ margin: 0 }}>
                <strong>What will happen: </strong>
                {routeNow.reason}{" "}
                {routeNow.kind === "run" && DISCLOSURE_TEXT[routeNow.disclosure]}
                {routeNow.kind === "confirm_cloud" && "You will be asked before anything is sent to the cloud."}
                {routeNow.kind === "blocked" && !online && device?.status !== "available" && " Basic mode (no AI) still works on this device."}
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

        <InputPanel tab={tab} onTab={setTab} onFile={onFile} busy={busy} textPanel={textPanel} />
        {(tab === "image" || tab === "pdf") && <OfflineReading />}

        {phase === "reading" && (
          <p role="status">
            Reading your file…{" "}
            {progress !== null && <progress className="meter" max={1} value={progress} aria-label="Reading progress" />}
          </p>
        )}

        <div className="toolbar" style={{ marginTop: "0.8rem" }}>
          <button type="button" className="btn" onClick={analyse} disabled={busy || notice.trim() === ""}>
            {phase === "analysing" ? "Analysing…" : "Analyse notice"}
          </button>
          {phase === "analysing" && (
            <button type="button" className="btn secondary" onClick={cancel}>
              Cancel
            </button>
          )}
          <button type="button" className="btn secondary" onClick={() => showBasic(notice, "You chose basic mode.")} disabled={busy || notice.trim() === ""}>
            Basic mode (no AI)
          </button>
        </div>
        {chunkProgress && phase === "analysing" && <p className="help">{chunkProgress}</p>}
      </section>

      {queue.length > 0 && (
        <section className="card" aria-labelledby="queue-h">
          <h2 id="queue-h" style={{ marginTop: 0 }}>Saved on this device</h2>
          <p className="help">These are stored only on this device and are never sent without asking you.</p>
          <ul>
            {queue.map((q) => (
              <li key={q.id}>
                <strong>{q.label}</strong> ({q.kind === "audio" ? "voice note" : "notice"}, saved {new Date(q.createdAt).toLocaleString()}):{" "}
                {online ? "Ready to send." : "Waiting for connection."}{" "}
                {online && (
                  <button type="button" className="btn secondary" onClick={() => sendQueued(q)} disabled={busy}>
                    Send “{q.label}” to Google&apos;s cloud now
                  </button>
                )}{" "}
                <button type="button" className="btn secondary" onClick={() => removeQueued(q.id).then(refreshQueue)}>
                  Delete “{q.label}”
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn secondary" onClick={() => clearQueue().then(refreshQueue)}>
            Delete everything saved
          </button>
        </section>
      )}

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
            No checklist is shown. You can edit the notice and try again, use basic mode, or switch to the stored sample.
          </p>
        </div>
      )}

      {pending && (
        <div ref={pendingRef} tabIndex={-1} className="banner warn" role="region" aria-labelledby="pending-h">
          <h2 id="pending-h">
            {pending.kind === "offer_device"
              ? "Run on this device?"
              : pending.kind === "queue_media"
                ? "Save the voice note for later?"
                : pending.kind === "confirm_cloud_media"
                  ? "Send the voice note to the cloud?"
                  : "Send your notice to the cloud?"}
          </h2>
          <p>
            {pending.reason}{" "}
            {pending.kind === "offer_device"
              ? "Your notice stays on this device; nothing is sent to Google's servers."
              : pending.kind === "queue_media"
                ? "It is kept only on this device. When you are online you will be asked again before it is sent."
                : pending.kind === "confirm_cloud_media"
                  ? "The recording will be sent to Google's cloud AI service to turn it into text."
                  : DISCLOSURE_TEXT.sent_to_cloud}
          </p>
          <div className="toolbar">
            {pending.kind === "offer_device" && (
              <button type="button" className="btn" onClick={() => runWith("only_on_device", true)}>
                Run on this device
              </button>
            )}
            {(pending.kind === "confirm_cloud" || pending.kind === "offer_cloud") && (
              <>
                <button type="button" className="btn" onClick={() => runWith("only_in_cloud", false)} disabled={!online}>
                  Send to Google&apos;s cloud and analyse
                </button>
                <button type="button" className="btn secondary" onClick={() => showBasic(notice, "You chose not to send your notice to the cloud.")}>
                  Use basic mode on this device instead
                </button>
              </>
            )}
            {pending.kind === "confirm_cloud_media" && (
              <button type="button" className="btn" onClick={() => transcribeAudio(pending.media, pending.name)} disabled={!online}>
                Send the voice note to Google&apos;s cloud
              </button>
            )}
            {pending.kind === "queue_media" && (
              <button type="button" className="btn" onClick={() => saveForLater({ kind: "audio", label: pending.name, payload: pending.media, mime: pending.media.type })}>
                Save on this device
              </button>
            )}
            <button type="button" className="btn secondary" onClick={() => { setPending(null); announce("Nothing was sent."); }}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
      {basic && <BasicMode ref={basicRef} sheet={basic.sheet} notice={basic.notice} reason={basic.reason} />}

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
      </Suspense>
    </>
  );
}
