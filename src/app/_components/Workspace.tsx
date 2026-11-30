"use client";

/**
 * /app workspace. Order (owner findings): title + helper -> input tabs -> sample links -> "Run on" + one status line ->
 * one primary button -> results. Nothing configurable sits above the input.
 * AI proposes, code decides: results come from src/workflow/analyse (verifier), origins from the SDK's inferenceSource.
 */
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type CapabilityReport, probeDeviceImageInput, probeDeviceModel } from "@/ai/capability";
import { readConfig } from "@/ai/config";
import { prepareDeviceModel, preloadSdk, providerFor, transcribeMedia } from "@/ai/firebase";
import { recognise } from "@/ai/ocr";
import { readPdf } from "@/ai/pdf";
import { type QueuedItem, clearQueue, enqueue, listQueued, removeQueued } from "@/ai/queue";
import { SAMPLES, sampleProvider, selectSample } from "@/ai/sample";
import type { FactSheet } from "@/core/facts";
import { NOTICE_MAX, validateNotice } from "@/core/notice";
import { type Processing, type SdkMode, recoveryFor, route, routeMedia } from "@/core/router";
import { DEFAULT_DEVICE_METHOD, type DeviceMethod } from "@/core/sentence-prompt";
import type { VerifiedTask } from "@/core/schema";
import type { AnalysisOk, AnalysisResult } from "@/workflow/analyse";
import { C } from "../copy";
import { Button, Dialog, DropZone, Segmented, Tabs, Toast } from "../_ui/ui";
import { OfflineHint } from "./OfflineReading";
import { speakWhenReady, stopSpeaking } from "./speech";

type Workflow = typeof import("@/workflow/analyse");
let workflowP: Promise<Workflow> | null = null;
let workflow: Workflow | null = null;
const loadWorkflow = () => (workflowP ??= import("@/workflow/analyse").then((m) => (workflow = m)));
const Results = lazy(() => import("./Results").then((m) => ({ default: m.Results })));
const BasicMode = lazy(() => import("./BasicMode").then((m) => ({ default: m.BasicMode })));

/** Move focus to an element that may still be loading (lazy views): retry each frame for up to 5 s. */
function focusWhenReady(ref: { current: HTMLElement | null }, deadline = Date.now() + 5000) {
  setTimeout(function tryFocus() {
    if (ref.current) ref.current.focus();
    else if (Date.now() < deadline) requestAnimationFrame(tryFocus);
  }, 80);
}

type Tab = "text" | "image" | "pdf" | "voice";
type Phase = "idle" | "preparing" | "analysing" | "reading";
type Pending =
  | { kind: "confirm_cloud" | "offer_cloud"; then?: "run" | "finish" }
  | { kind: "offer_device" }
  | { kind: "confirm_cloud_media"; media: Blob; name: string }
  | { kind: "queue_media"; media: Blob; name: string };

interface TextSource {
  label: string;
  check: boolean;
  cloudOffer?: { media: Blob; name: string };
}

const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp";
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

export function Workspace() {
  const config = useMemo(() => readConfig(), []);
  const liveReady = config.firebase !== null && config.appCheck.kind !== "none";
  const online = useOnline();

  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<Tab>("text");
  const [source, setSource] = useState<TextSource | null>(null);
  const [sampleId, setSampleId] = useState<(typeof SAMPLES)[number]["id"] | null>(null);
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [processing, setProcessing] = useState<Processing>("auto");
  const [deviceMethod, setDeviceMethod] = useState<DeviceMethod>(DEFAULT_DEVICE_METHOD);
  const [sessionConsent, setSessionConsent] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [counter, setCounter] = useState<{ done: number; total: number } | null>(null);
  const [device, setDevice] = useState<CapabilityReport | null>(null);
  const [deviceImage, setDeviceImage] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [basic, setBasic] = useState<{ sheet: FactSheet; notice: string; partial: boolean } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [dontAsk, setDontAsk] = useState(false);
  const [queue, setQueue] = useState<QueuedItem[]>([]);
  const [emptyHint, setEmptyHint] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [recording, setRecording] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const resultsRef = useRef<HTMLHeadingElement>(null);
  const basicRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLHeadingElement>(null);
  const noticeRef = useRef<HTMLTextAreaElement>(null);
  const sourceRef = useRef<HTMLDivElement>(null);
  const announcedSteps = useRef<Set<string>>(new Set());
  const focusedPartial = useRef(false);
  const recorder = useRef<MediaRecorder | null>(null);

  const announce = useCallback((m: string) => {
    setAnnouncement("");
    setTimeout(() => setAnnouncement(m), 50);
  }, []);
  const refreshQueue = useCallback(() => {
    listQueued().then(setQueue, () => setQueue([]));
  }, []);

  useEffect(() => {
    let alive = true;
    probeDeviceModel().then((d) => alive && setDevice(d));
    probeDeviceImageInput().then((b) => alive && setDeviceImage(b));
    refreshQueue();
    if (liveReady) preloadSdk();
    // OCR/PDF engines load only on use. The analysis code and result views are warmed when idle, for offline use.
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

  const routeNow = route({ input: "text", processing, device: device?.status ?? null, online, cloudConsent: sessionConsent });
  const busy = phase !== "idle";
  const ok = result?.ok ? result : null;

  /* ---------------- basic reading ---------------- */
  const showBasic = async (text: string, partial = false) => {
    setPending(null);
    if (!partial) setResult(null);
    const { extractFacts } = await import("@/core/facts");
    setBasic({ sheet: extractFacts(text), notice: text, partial });
    announce(`${C.basic.title}. ${C.basic.helper}`);
    focusWhenReady(basicRef);
  };

  /* ---------------- results ---------------- */
  const announceNewSteps = (r: AnalysisOk) => {
    const shown = r.plan.tasks.filter((t) => t.evidence.status !== "unsupported");
    shown.forEach((t, i) => {
      if (announcedSteps.current.has(t.id)) return;
      announcedSteps.current.add(t.id);
      announce(C.results.stepReady(i + 1, t.action));
    });
  };

  const finish = (r: AnalysisResult, mode: SdkMode | null) => {
    abortRef.current = null;
    setPhase("idle");
    setCounter(null);
    setResult(r);
    console.debug("[accessbridge]", workflow?.describeForLog(r)); // metadata only: never the notice text
    if (r.ok) {
      const shown = r.plan.tasks.filter((t) => t.evidence.status !== "unsupported");
      announce(C.results.announce(shown.length, r.plan.counts.needs_review));
      focusWhenReady(resultsRef);
      return;
    }
    const rec = mode ? recoveryFor(r.code, { sdkMode: mode, device: device?.status ?? null, online: navigator.onLine }) : null;
    if (rec) {
      setPending(rec.kind === "offer_device" ? { kind: "offer_device" } : { kind: "offer_cloud", then: "run" });
      return;
    }
    announce(`${C.errors.title}. ${r.message}`);
    focusWhenReady(errorRef);
  };

  const runOptions = (ctrl: AbortController, mode: SdkMode) => ({
    signal: ctrl.signal,
    preference: (mode === "only_in_cloud" ? "cloud_only" : "prefer_on_device") as "cloud_only" | "prefer_on_device",
    onChunk: (done: number, total: number) => setCounter({ done, total }),
    onPartial: (p: AnalysisOk) => {
      setResult(p);
      announceNewSteps(p);
      if (!focusedPartial.current) {
        focusedPartial.current = true;
        focusWhenReady(resultsRef);
      }
    },
  });

  const runWith = async (mode: SdkMode, deviceRun: boolean) => {
    setPending(null);
    setBasic(null);
    setResult(null);
    announcedSteps.current = new Set();
    focusedPartial.current = false;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const method: DeviceMethod = deviceRun ? deviceMethod : "single";
    if (usesDevice(mode) && device && ["available", "downloadable", "downloading"].includes(device.status)) {
      // Inside the click: the SDK needs the device model initialised before it will use it.
      setPhase("preparing");
      setProgress(0);
      try {
        await prepareDeviceModel((f) => setProgress(f), mode, method === "sentence" ? "sentence" : method === "batch" ? "batch" : "plan");
      } catch {
        /* the run below reports what actually happened */
      }
      setProgress(null);
    }
    setPhase("analysing");
    announce(C.workspace.working);
    const { analyseWithMethod } = await loadWorkflow();
    const r = await analyseWithMethod(notice, providerFor(mode), runOptions(ctrl, mode), method);
    finish(r, mode);
  };

  const runSample = async () => {
    if (!sampleId) return;
    selectSample(sampleId);
    setBasic(null);
    setResult(null);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setPhase("analysing");
    const { analyseNotice } = await loadWorkflow();
    finish(await analyseNotice(notice, sampleProvider, { signal: ctrl.signal, preference: "prefer_on_device" }), null);
  };

  const makeChecklist = async () => {
    setPending(null);
    if (notice.trim() === "") {
      setEmptyHint(true);
      announce(C.workspace.addFirst);
      setTab("text");
      setTimeout(() => noticeRef.current?.focus(), 30);
      return;
    }
    if (sampleId) return runSample();
    // Validate on this device first: an unusable notice is never offered to the cloud.
    const v = validateNotice(notice);
    if (!v.ok) {
      setResult({ ok: false, stage: "input", code: v.code, message: v.message });
      announce(`${C.errors.title}. ${v.message}`);
      focusWhenReady(errorRef);
      return;
    }
    const r = routeNow;
    if (r.kind === "run") return runWith(r.sdkMode, r.chunked);
    if (r.kind === "blocked") {
      if (!online && device?.status !== "available") return showBasic(notice);
      setResult({ ok: false, stage: "input", code: "ROUTE_BLOCKED", message: r.reason });
      announce(r.reason);
      focusWhenReady(errorRef);
      return;
    }
    setPending(r.kind === "offer_device" ? { kind: "offer_device" } : { kind: r.kind, then: "run" });
  };

  /** After a stall: the remaining sentences go to the cloud (after consent), merged with the device steps. */
  const finishInCloud = async () => {
    if (!ok?.stalled) return;
    setPending(null);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setPhase("analysing");
    const { continueBySentence } = await loadWorkflow();
    finish(await continueBySentence(ok, providerFor("only_in_cloud"), runOptions(ctrl, "only_in_cloud")), "only_in_cloud");
  };

  const sendToCloud = () => {
    if (dontAsk) setSessionConsent(true);
    if (pending && "then" in pending && pending.then === "finish") return finishInCloud();
    return runWith("only_in_cloud", false);
  };

  const recheck = async (prev: AnalysisOk) => {
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setPhase("analysing");
    const { recheckGaps } = await loadWorkflow();
    const r = await recheckGaps(prev, providerFor("only_in_cloud"), { signal: ctrl.signal, preference: "cloud_only" });
    abortRef.current = null;
    setPhase("idle");
    if (r.ok) {
      setResult(r);
      announce(C.results.announce(r.plan.tasks.filter((t) => t.evidence.status !== "unsupported").length, r.plan.counts.needs_review));
      focusWhenReady(resultsRef);
    } else {
      setToast(r.message);
    }
  };

  /* ---------------- input: files become text ---------------- */
  const applyText = (text: string, src: TextSource) => {
    setNotice(text.slice(0, NOTICE_MAX));
    setSampleId(null);
    setSource(src);
    setTab("text");
    setFile(null);
    setPhase("idle");
    setProgress(null);
    const empty = text.trim() === "";
    announce(empty ? `${src.label} ${C.workspace.source.none}` : `${src.label} ${C.workspace.source.check}`);
    setTimeout(() => sourceRef.current?.focus(), 80);
  };

  const failRead = (message: string) => {
    setPhase("idle");
    setProgress(null);
    setFile(null);
    setResult({ ok: false, stage: "input", code: "READ_FAILED", message });
    announce(message);
    focusWhenReady(errorRef);
  };

  const transcribeImage = async (img: Blob, name: string, forceCloud = false) => {
    const r = forceCloud
      ? ({ kind: "cloud" } as const)
      : routeMedia({ media: "image", processing, device: device?.status ?? null, deviceImageInput: deviceImage, online, cloudConsent: sessionConsent });
    setPhase("reading");
    setResult(null);
    setBasic(null);
    setPending(null);
    try {
      if (r.kind === "device_model") {
        await prepareDeviceModel(() => {}, "only_on_device", "transcribe").catch(() => {});
        const t = await transcribeMedia(img, "only_on_device", new AbortController().signal);
        return applyText(t.text, { label: t.origin === "on_device" ? C.workspace.source.deviceModel(name) : C.workspace.source.cloud(name), check: true });
      }
      if (r.kind === "cloud") {
        const t = await transcribeMedia(img, "only_in_cloud", new AbortController().signal);
        return applyText(t.text, { label: C.workspace.source.cloud(name), check: true });
      }
      if (r.kind === "local_ocr") {
        const o = await recognise(img, (p) => setProgress(p));
        return applyText(o.text, {
          label: C.workspace.source.ocr(name),
          check: true,
          cloudOffer: r.cloudOffer && liveReady ? { media: img, name } : undefined,
        });
      }
      failRead(C.errors.title);
    } catch (e) {
      failRead(e instanceof Error && "userMessage" in e ? String((e as { userMessage: string }).userMessage) : C.errors.title);
    }
  };

  const transcribeAudio = async (audio: Blob, name: string) => {
    setPhase("reading");
    setPending(null);
    try {
      const t = await transcribeMedia(audio, "only_in_cloud", new AbortController().signal);
      applyText(t.text, { label: C.workspace.source.voice(name), check: true });
    } catch (e) {
      failRead(e instanceof Error && "userMessage" in e ? String((e as { userMessage: string }).userMessage) : C.errors.title);
    }
  };

  const onFile = async (kind: "image" | "pdf" | "audio", blob: Blob, name: string) => {
    setResult(null);
    setBasic(null);
    setFile({ name, size: blob.size });
    if (kind === "image") return transcribeImage(blob, name);
    if (kind === "audio") {
      const r = routeMedia({ media: "audio", processing, device: device?.status ?? null, deviceImageInput: deviceImage, online, cloudConsent: sessionConsent });
      if (r.kind === "cloud") return transcribeAudio(blob, name);
      if (r.kind === "blocked") return failRead(r.reason);
      setPending(r.kind === "queue" ? { kind: "queue_media", media: blob, name } : { kind: "confirm_cloud_media", media: blob, name });
      return;
    }
    setPhase("reading");
    try {
      const pdf = await readPdf(blob);
      const parts: string[] = [];
      for (const p of pdf.pages) parts.push(p.image ? (await recognise(p.image, (x) => setProgress(x))).text : p.text);
      applyText(parts.join("\n\n"), { label: C.workspace.source.pdf(name, pdf.pages.length), check: pdf.pages.some((p) => p.image) });
    } catch {
      failRead(C.errors.title);
    }
  };

  const tryFlyer = async () => {
    try {
      const blob = await (await fetch("/samples/lagoon-city-registration-flyer.png")).blob();
      setTab("image");
      await onFile("image", blob, "sample flyer");
    } catch {
      setToast(C.errors.title);
    }
  };

  const trySample = (id: (typeof SAMPLES)[number]["id"] = "clean") => {
    selectSample(id);
    setSampleId(id);
    setNotice(SAMPLES.find((s) => s.id === id)!.notice);
    setSource({ label: C.workspace.sampleLabel, check: false });
    setTab("text");
    setResult(null);
    setBasic(null);
  };

  // Deep links: /app?sample=flyer | clean | omitted | injected, and the Web Share Target (/app?shared=1).
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const sample = q.get("sample");
    // Deferred to the next tick: a one-time deep link, not state derived during the effect.
    setTimeout(() => {
      if (sample === "flyer") void tryFlyer();
      else if (sample && SAMPLES.some((s) => s.id === sample)) trySample(sample as (typeof SAMPLES)[number]["id"]);
    }, 0);
    if (!q.has("shared") || !("caches" in window)) return;
    history.replaceState(null, "", "/app");
    (async () => {
      const cache = await caches.open("ab-edge-shared");
      const shared = await cache.match("/shared/file");
      const text = await cache.match("/shared/text");
      await Promise.all((await cache.keys()).map((k) => cache.delete(k)));
      if (text) applyText(await text.text(), { label: C.workspace.source.shared, check: false });
      else if (shared) {
        const blob = await shared.blob();
        const name = decodeURIComponent(shared.headers.get("x-name") ?? "shared file");
        if (blob.type === "application/pdf") onFile("pdf", blob, name);
        else if (blob.type.startsWith("image/")) onFile("image", blob, name);
      }
    })();
    // run once on load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Paste a screenshot while the Photo tab is open.
  useEffect(() => {
    if (tab !== "image") return;
    const onPaste = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"))?.getAsFile();
      if (f) {
        e.preventDefault();
        onFile("image", f, "pasted screenshot");
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const record = async () => {
    if (recording) return recorder.current?.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const rec = new MediaRecorder(stream, { mimeType: type });
      const parts: Blob[] = [];
      rec.ondataavailable = (ev) => ev.data.size && parts.push(ev.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        onFile("audio", new Blob(parts, { type }), "voice recording");
      };
      recorder.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setToast(C.errors.title);
    }
  };

  /* ---------------- queue ---------------- */
  const saveForLater = async (item: Omit<QueuedItem, "id" | "createdAt">) => {
    await enqueue(item);
    refreshQueue();
    setPending(null);
    setToast(C.queue.saved);
  };
  const sendQueued = async (q: QueuedItem) => {
    await removeQueued(q.id);
    refreshQueue();
    if (q.kind === "audio") return transcribeAudio(q.payload as Blob, q.label);
    setNotice(q.payload as string);
    await runWith("only_in_cloud", false);
  };

  /* ---------------- status line under "Run on" ---------------- */
  const pct = progress === null ? null : Math.round(progress * 100);
  // One short sentence per choice and device state (no repetition).
  const S = C.workspace.status;
  const ready = device?.status === "available";
  const canDownload = device?.status === "downloadable" || device?.status === "downloading";
  const statusLine =
    processing === "cloud"
      ? S.cloud
      : phase === "preparing"
        ? S.downloading(pct)
        : !device
          ? S.checking
          : processing === "device"
            ? ready
              ? S.deviceReady
              : canDownload
                ? S.deviceDownloadable
                : S.deviceUnavailable
            : ready
              ? sessionConsent
                ? S.autoReadyConsented
                : S.autoReady
              : canDownload
                ? S.autoDownloadable
                : sessionConsent
                  ? S.autoUnavailableConsented
                  : S.autoUnavailable;

  const primaryLabel =
    phase === "analysing" && counter && counter.total > 1
      ? C.workspace.checked(counter.done, counter.total)
      : phase === "preparing"
        ? C.workspace.preparing(pct)
        : phase === "analysing"
          ? C.workspace.working
          : phase === "reading"
            ? C.workspace.reading
            : C.workspace.primary;
  const hasResult = !!(result || basic);
  const gaps = ok && !ok.partial && ok.runs.some((r) => r.origin === "on_device") && workflow ? workflow.gapSummary(ok) : null;
  const offlineNoDevice = !online && device?.status !== "available";

  const textPanel = (
    <div className="stack-sm">
      {source && (
        <div ref={sourceRef} tabIndex={-1} className="note stack-sm" role="region" aria-label={C.workspace.sourceRegion}>
          <p>
            <strong>{source.label}</strong> {source.check && C.workspace.source.check}
          </p>
          <div className="row">
            <Button variant="quiet" onClick={() => void speakWhenReady(notice.split(/\n+/).filter(Boolean))} disabled={!notice.trim()}>
              {C.workspace.readAloud}
            </Button>
            <Button variant="quiet" onClick={() => stopSpeaking()}>
              {C.workspace.stopReading}
            </Button>
            {source.cloudOffer && online && (
              <Button variant="quiet" onClick={() => transcribeImage(source.cloudOffer!.media, source.cloudOffer!.name, true)} disabled={busy}>
                {C.workspace.readAgainCloud}
              </Button>
            )}
          </div>
        </div>
      )}
      <label className="sr-only" htmlFor="notice">
        {C.workspace.noticeLabel}
      </label>
      <textarea
        id="notice"
        ref={noticeRef}
        value={notice}
        onChange={(e) => {
          setNotice(e.target.value);
          setSampleId(null);
          setEmptyHint(false);
        }}
        aria-describedby="notice-help"
        aria-invalid={emptyHint || notice.length > NOTICE_MAX}
        spellCheck={false}
      />
      <p id="notice-help" className={emptyHint ? "status status-check" : "muted small"}>
        {emptyHint ? C.workspace.addFirst : `${C.workspace.noticeHelp} ${C.workspace.count(notice.length, NOTICE_MAX)}`}
      </p>
    </div>
  );

  return (
    <>
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

      <section aria-labelledby="ws-title" className="stack">
        <div className="title-block">
          <h1 id="ws-title">{C.workspace.title}</h1>
          <p className="muted">{C.workspace.helper}</p>
        </div>

        <Tabs
          label={C.workspace.title}
          tabs={[
            { id: "text" as Tab, label: C.workspace.tabs.text },
            { id: "image" as Tab, label: C.workspace.tabs.image },
            { id: "pdf" as Tab, label: C.workspace.tabs.pdf },
            { id: "voice" as Tab, label: C.workspace.tabs.voice },
          ]}
          value={tab}
          onChange={setTab}
        >
          {tab === "text" && textPanel}
          {tab === "image" && (
            <div className="stack-sm">
              <DropZone
                accept={IMAGE_ACCEPT}
                dropLabel={C.workspace.drop.image}
                chooseLabel={C.workspace.choose.image}
                file={phase === "reading" ? file : null}
                onFile={(f) => onFile(f.type === "application/pdf" ? "pdf" : "image", f, f.name)}
                onRemove={() => setFile(null)}
                disabled={busy}
                extra={
                  <label className="btn btn-secondary">
                    {C.workspace.choose.camera}
                    <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && onFile("image", e.target.files[0], e.target.files[0].name)} />
                  </label>
                }
              />
              <p className="muted small">{C.workspace.pasteHint}</p>
              <OfflineHint />
            </div>
          )}
          {tab === "pdf" && (
            <div className="stack-sm">
              <DropZone
                accept="application/pdf"
                dropLabel={C.workspace.drop.pdf}
                chooseLabel={C.workspace.choose.pdf}
                file={phase === "reading" ? file : null}
                onFile={(f) => onFile("pdf", f, f.name)}
                onRemove={() => setFile(null)}
                disabled={busy}
              />
              <OfflineHint />
            </div>
          )}
          {tab === "voice" && (
            <div className="stack-sm">
            <p className="muted small">{C.workspace.voiceNote}</p>
            <DropZone
              accept="audio/*"
              dropLabel={C.workspace.drop.voice}
              chooseLabel={C.workspace.choose.voice}
              file={phase === "reading" ? file : null}
              onFile={(f) => onFile("audio", f, f.name)}
              onRemove={() => setFile(null)}
              disabled={busy}
              extra={
                <Button onClick={record} aria-pressed={recording}>
                  {recording ? C.workspace.choose.stop : C.workspace.choose.record}
                </Button>
              }
            />
            </div>
          )}
        </Tabs>

        {phase === "reading" && (
          <div role="status" className="stack-sm">
            <p>{C.workspace.reading}</p>
            {progress !== null && <progress className="progress" max={1} value={progress} aria-label={C.workspace.reading} />}
          </div>
        )}

        <div className="row" style={{ gap: "var(--s-4)" }}>
          <Button variant="quiet" onClick={tryFlyer} disabled={busy}>
            {C.workspace.tryFlyer}
          </Button>
          <Button variant="quiet" onClick={() => trySample("clean")} disabled={busy}>
            {C.workspace.trySample}
          </Button>
        </div>

        {liveReady && !sampleId && (
          <div className="stack-sm">
            <Segmented
              legend={C.workspace.runOn}
              name="run-on"
              options={(["auto", "device", "cloud"] as const).map((id) => ({ id, label: C.workspace.runShort[id], title: C.workspace.runOptions[id] }))}
              value={processing}
              onChange={setProcessing}
              describedBy="run-status"
            />
            <p id="run-status" className="muted small">
              <span id="device-status">{statusLine}</span>
            </p>
            {device && (device.status === "downloadable" || device.status === "downloading") && processing !== "cloud" && phase === "idle" && (
              <Button
                variant="quiet"
                onClick={async () => {
                  setPhase("preparing");
                  try {
                    await prepareDeviceModel((f) => setProgress(f));
                  } catch {
                    /* the status line shows the outcome */
                  }
                  setDevice(await probeDeviceModel());
                  setPhase("idle");
                  setProgress(null);
                }}
              >
                {C.workspace.device.getReady}
              </Button>
            )}
          </div>
        )}

        {offlineNoDevice && (
          <p className="status status-check" role="note">
            {C.workspace.offline}
          </p>
        )}

        <div className="row">
          <Button variant={hasResult ? "secondary" : "primary"} large onClick={phase === "idle" ? makeChecklist : undefined} aria-busy={busy} aria-live="polite">
            {primaryLabel}
          </Button>
          {(phase === "analysing" || phase === "preparing") && (
            <Button variant="secondary" large onClick={() => abortRef.current?.abort()}>
              {C.workspace.cancel}
            </Button>
          )}
          {phase === "idle" && notice.trim() !== "" && (
            <Button variant="quiet" onClick={() => showBasic(notice)}>
              {offlineNoDevice ? C.workspace.offlineAction : C.workspace.basicQuiet}
            </Button>
          )}
        </div>
      </section>

      {queue.length > 0 && (
        <section aria-labelledby="queue-h" className="section stack-sm">
          <h2 id="queue-h">{C.queue.title}</h2>
          <ul className="steps">
            {queue.map((q) => (
              <li key={q.id} className="card stack-sm">
                <p>
                  <strong>{q.label}</strong> <span className="muted">· {online ? C.queue.ready : C.queue.waiting}</span>
                </p>
                <div className="row">
                  {online && (
                    <Button onClick={() => sendQueued(q)} disabled={busy}>
                      {C.queue.send(q.label)}
                    </Button>
                  )}
                  <Button variant="quiet" onClick={() => removeQueued(q.id).then(refreshQueue)}>
                    {C.queue.remove(q.label)}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <Button variant="quiet" onClick={() => clearQueue().then(refreshQueue)}>
            {C.queue.clear}
          </Button>
        </section>
      )}

      {result && !result.ok && (
        <section className="section stack-sm" aria-labelledby="err-h">
          <h2 id="err-h" ref={errorRef} tabIndex={-1}>
            {C.errors.title}
          </h2>
          <p role="alert">{result.message}</p>
          <p className="muted">{C.errors.keep}</p>
          <div className="row">
            <Button onClick={makeChecklist}>{C.errors.tryAgain}</Button>
            {liveReady && online && processing !== "cloud" && (
              <Button variant="secondary" onClick={() => setPending({ kind: "confirm_cloud", then: "run" })}>
                {C.errors.tryCloud}
              </Button>
            )}
            {notice.trim() && (
              <Button variant="quiet" onClick={() => showBasic(notice)}>
                {C.errors.tryBasic}
              </Button>
            )}
          </div>
          {process.env.NODE_ENV !== "production" && result.diagnostic && <p className="muted small">{result.diagnostic}</p>}
        </section>
      )}

      <Suspense fallback={null}>
        {ok && (
          <Results
            ref={resultsRef}
            result={ok}
            sample={!!sampleId}
            busy={busy}
            online={online}
            gaps={gaps && gaps.chunks > 0 ? gaps.chunks : 0}
            onRecheck={() => recheck(ok)}
            onFinishCloud={() => setPending({ kind: "confirm_cloud", then: "finish" })}
            onBasicRest={() => workflow && showBasic(workflow.remainingText(ok), true)}
            onToast={setToast}
            technical={{ method: deviceMethod, onMethod: setDeviceMethod, browser: device ? `${device.browser} — ${device.explanation}` : null }}
            ask={
              liveReady
                ? {
                    canDevice: device?.status === "available" && processing !== "cloud",
                    canCloud: online && processing !== "device",
                    run: async (q, where) => {
                      const mode = where === "device" ? "only_on_device" : "only_in_cloud";
                      const o = await providerFor(mode).ask!(ok.notice, q, {
                        signal: new AbortController().signal,
                        preference: where === "device" ? "prefer_on_device" : "cloud_only",
                      });
                      return { raw: o.rawText, origin: o.origin };
                    },
                  }
                : undefined
            }
          />
        )}
        {basic && <BasicMode ref={basicRef} sheet={basic.sheet} notice={basic.notice} primary={!ok} />}
      </Suspense>

      {pending && (pending.kind === "confirm_cloud" || pending.kind === "offer_cloud") && (
        <Dialog
          title={C.dialogs.cloudTitle}
          onClose={() => {
            setPending(null);
            announce(C.dialogs.nothingSent);
          }}
          actions={
            <>
              <Button variant="primary" onClick={sendToCloud} disabled={!online}>
                {C.dialogs.cloudSend}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setPending(null);
                  announce(C.dialogs.nothingSent);
                  if (pending.then !== "finish") void showBasic(notice);
                }}
              >
                {C.dialogs.cloudKeep}
              </Button>
            </>
          }
        >
          <p>{C.dialogs.cloudText}</p>
          <label className="check">
            <input type="checkbox" checked={dontAsk} onChange={(e) => setDontAsk(e.target.checked)} />
            {C.dialogs.dontAsk}
          </label>
        </Dialog>
      )}
      {pending?.kind === "offer_device" && (
        <Dialog
          title={C.dialogs.deviceTitle}
          onClose={() => setPending(null)}
          actions={
            <>
              <Button variant="primary" onClick={() => runWith("only_on_device", true)}>
                {C.dialogs.deviceRun}
              </Button>
              <Button variant="secondary" onClick={() => setPending(null)}>
                {C.common.cancel}
              </Button>
            </>
          }
        >
          <p>{C.dialogs.deviceText}</p>
        </Dialog>
      )}
      {pending?.kind === "confirm_cloud_media" && (
        <Dialog
          title={C.dialogs.voiceTitle}
          onClose={() => setPending(null)}
          actions={
            <>
              <Button variant="primary" onClick={() => transcribeAudio(pending.media, pending.name)} disabled={!online}>
                {C.dialogs.voiceSend}
              </Button>
              <Button variant="secondary" onClick={() => { setPending(null); setFile(null); announce(C.dialogs.nothingSent); }}>
                {C.common.cancel}
              </Button>
            </>
          }
        >
          <p>{C.dialogs.voiceText}</p>
        </Dialog>
      )}
      {pending?.kind === "queue_media" && (
        <Dialog
          title={C.dialogs.saveTitle}
          onClose={() => setPending(null)}
          actions={
            <>
              <Button variant="primary" onClick={() => saveForLater({ kind: "audio", label: pending.name, payload: pending.media, mime: pending.media.type })}>
                {C.dialogs.save}
              </Button>
              <Button variant="secondary" onClick={() => { setPending(null); setFile(null); }}>
                {C.common.cancel}
              </Button>
            </>
          }
        >
          <p>{C.dialogs.saveText}</p>
        </Dialog>
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  );
}

export type { VerifiedTask };
