"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";

export type InputTab = "text" | "image" | "pdf" | "voice";
const TABS: { id: InputTab; label: string }[] = [
  { id: "text", label: "Text" },
  { id: "image", label: "Image" },
  { id: "pdf", label: "PDF" },
  { id: "voice", label: "Voice" },
];

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

/**
 * Input tabs (WAI-ARIA tabs pattern: arrow keys move between tabs, Tab moves into the panel).
 * Files never leave this component except through the callbacks; routing and disclosure happen in the parent.
 */
function FileButton({
  label,
  accept,
  capture,
  onChange,
  disabled,
}: {
  label: string;
  accept: string;
  capture?: "environment" | "user";
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="btn secondary" onClick={() => ref.current?.click()} disabled={disabled}>
        {label}
      </button>
      <input ref={ref} type="file" accept={accept} capture={capture} onChange={onChange} hidden tabIndex={-1} aria-hidden="true" />
    </>
  );
}

export function InputPanel({
  tab,
  onTab,
  onFile,
  busy,
  textPanel,
}: {
  tab: InputTab;
  onTab: (t: InputTab) => void;
  onFile: (kind: "image" | "pdf" | "audio", file: Blob, name: string) => void;
  busy: boolean;
  textPanel: React.ReactNode;
}) {
  const tabRefs = useRef<Record<InputTab, HTMLButtonElement | null>>({ text: null, image: null, pdf: null, voice: null });
  const [dragging, setDragging] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  // Paste a screenshot (Ctrl+V) while the Image tab is open.
  useEffect(() => {
    if (tab !== "image") return;
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => IMAGE_TYPES.includes(i.type));
      const file = item?.getAsFile();
      if (file) {
        e.preventDefault();
        onFile("image", file, "pasted image");
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [tab, onFile]);

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const next = e.key === "ArrowRight" ? (i + 1) % TABS.length : e.key === "ArrowLeft" ? (i - 1 + TABS.length) % TABS.length : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    onTab(TABS[next].id);
    tabRefs.current[TABS[next].id]?.focus();
  };

  const pick = (kind: "image" | "pdf" | "audio") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) onFile(kind, f, f.name);
    e.target.value = "";
  };

  const startRec = async () => {
    setRecError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const rec = new MediaRecorder(stream, { mimeType: type });
      chunks.current = [];
      rec.ondataavailable = (ev) => ev.data.size && chunks.current.push(ev.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        onFile("audio", new Blob(chunks.current, { type }), "voice recording");
      };
      recorder.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setRecError("The microphone could not be used. Check the browser's microphone permission, or upload a voice note instead.");
    }
  };

  return (
    <div className="input-panel">
      <div role="tablist" aria-label="Type of notice" className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[t.id] = el;
            }}
            role="tab"
            type="button"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            className="tab"
            onClick={() => onTab(t.id)}
            onKeyDown={onTabKey}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="tabpanel">
        {tab === "text" && textPanel}

        {tab === "image" && (
          <div
            className={`dropzone${dragging ? " dragging" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = [...e.dataTransfer.files].find((x) => IMAGE_TYPES.includes(x.type) || x.type === "application/pdf");
              if (f) onFile(f.type === "application/pdf" ? "pdf" : "image", f, f.name);
            }}
          >
            <p style={{ marginTop: 0 }}>
              A screenshot or photo of a notice, such as a flyer shared on WhatsApp. Choose a file, take a photo, paste a
              screenshot with Ctrl+V, or drop a file here.
            </p>
            <div className="toolbar">
              <FileButton label="Choose an image" accept="image/png,image/jpeg,image/webp" onChange={pick("image")} disabled={busy} />
              <FileButton label="Take a photo" accept="image/*" capture="environment" onChange={pick("image")} disabled={busy} />
            </div>
          </div>
        )}

        {tab === "pdf" && (
          <div>
            <p style={{ marginTop: 0 }}>
              Text PDFs are read on this device. Scanned pages are read like images.
            </p>
            <FileButton label="Choose a PDF" accept="application/pdf" onChange={pick("pdf")} disabled={busy} />
          </div>
        )}

        {tab === "voice" && (
          <div>
            <p style={{ marginTop: 0 }}>
              Record or upload a voice note or announcement. Voice notes can only be turned into text in the cloud; you
              will be asked before anything is sent.
            </p>
            <div className="toolbar">
              {!recording ? (
                <button type="button" className="btn secondary" onClick={startRec} disabled={busy}>
                  Start recording
                </button>
              ) : (
                <button type="button" className="btn" onClick={() => recorder.current?.stop()}>
                  Stop recording
                </button>
              )}
              <FileButton label="Upload a voice note" accept="audio/*" onChange={pick("audio")} disabled={busy || recording} />
            </div>
            {recording && <p role="status">Recording… choose “Stop recording” when you are done.</p>}
            {recError && <p role="alert">{recError}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
