"use client";

import { useEffect, useState } from "react";
import { probeDeviceModel } from "@/ai/capability";
import { parseModelOutput } from "@/ai/parse";
import {
  createFirebaseProvider,
  diagnose,
  prepareDeviceModel,
  primeAppCheck,
  type SdkMode,
} from "@/ai/firebase";
import { InferenceError } from "@/ai/types";
import { validateNotice } from "@/domain/notice";
import { verifyProposal } from "@/domain/verify";
import { SAMPLES } from "@/ai/sample";

// ACCESSBRIDGE_DEV_PROBE — must never appear in a production build.
const MODES: SdkMode[] = ["only_on_device", "prefer_on_device", "only_in_cloud", "prefer_in_cloud"];

interface ProbeRow {
  at: string;
  mode: SdkMode;
  noticeId: string;
  deviceStatusBefore: string;
  deviceInit: string;
  ok: boolean;
  origin?: string;
  latencyMs?: number;
  errorCode?: string;
  diagnostic?: string;
  parse?: string;
  planStatus?: string;
  counts?: unknown;
  taskCount?: number;
  followUps?: number;
  omissions?: number;
  conflicts?: number;
  issueCodes?: string[];
}

declare global {
  interface Window {
    __probeResults?: ProbeRow[];
  }
}

export function HybridProbe() {
  const [rows, setRows] = useState<ProbeRow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [noticeIdx, setNoticeIdx] = useState(0);
  const [prime, setPrime] = useState("not run");
  const [device, setDevice] = useState("checking…");

  useEffect(() => {
    probeDeviceModel().then((d) => setDevice(`${d.status} — ${d.browser}`));
    // Initialises App Check so that, with the debug provider on localhost, the SDK prints its debug token for the OWNER to register.
    primeAppCheck().then((r) => setPrime(r.ok ? "token obtained" : `not yet: ${r.diagnostic}`));
  }, []);

  const run = async (mode: SdkMode) => {
    setBusy(mode);
    const sample = SAMPLES[noticeIdx];
    const row: ProbeRow = {
      at: new Date().toISOString(),
      mode,
      noticeId: sample.id,
      deviceStatusBefore: (await probeDeviceModel()).status,
      deviceInit: "n/a",
      ok: false,
    };
    // initializeDeviceModel() runs here, inside the click handler (user gesture).
    if (mode !== "only_in_cloud") {
      try {
        await prepareDeviceModel(() => {}, mode);
        row.deviceInit = "initialised";
      } catch (e) {
        row.deviceInit = `failed: ${e instanceof InferenceError ? e.diagnostic : diagnose(e)}`;
      }
    }
    const v = validateNotice(sample.notice);
    if (!v.ok) {
      row.errorCode = "INPUT";
    } else {
      try {
        const out = await createFirebaseProvider(mode).analyse(v.text, {
          signal: new AbortController().signal,
          preference: "prefer_on_device",
        });
        row.ok = true;
        row.origin = out.origin; // straight from response.inferenceSource
        row.latencyMs = out.latencyMs;
        const parsed = parseModelOutput(out.rawText);
        row.parse = parsed.ok ? "ok" : parsed.code;
        if (parsed.ok) {
          const plan = verifyProposal(v.text, parsed.proposal);
          row.planStatus = plan.status;
          row.counts = plan.counts;
          row.taskCount = plan.tasks.length;
          row.followUps = plan.followUps.length;
          row.omissions = plan.omissions.length;
          row.conflicts = plan.conflicts.length;
          row.issueCodes = plan.tasks.flatMap((t) => t.evidence.issues.map((i) => i.code));
        }
      } catch (e) {
        row.errorCode = e instanceof InferenceError ? e.code : "UNKNOWN";
        row.diagnostic = e instanceof InferenceError ? e.diagnostic : diagnose(e);
      }
    }
    setRows((prev) => {
      const next = [...prev, row];
      window.__probeResults = next;
      return next;
    });
    setBusy(null);
  };

  return (
    <main className="shell" data-testid="ACCESSBRIDGE_DEV_PROBE">
      <h1>Developer probe: Firebase AI Logic hybrid modes</h1>
      <p className="help">
        Development only. Runs the synthetic sample notice through each real SDK mode and records what the SDK reports.
        Records metadata only; no notice text, keys or tokens are shown.
      </p>
      <div className="card">
        <p><strong>On-device model status:</strong> {device}</p>
        <p><strong>App Check token at page load:</strong> {prime}</p>
        <label htmlFor="n">Sample notice</label>
        <select id="n" value={noticeIdx} onChange={(e) => setNoticeIdx(Number(e.target.value))}>
          {SAMPLES.map((s, i) => (
            <option key={s.id} value={i}>{s.title}</option>
          ))}
        </select>
        <div className="toolbar" style={{ marginTop: "0.8rem" }}>
          {MODES.map((m) => (
            <button key={m} className="btn" disabled={busy !== null} onClick={() => run(m)}>
              {busy === m ? "Running…" : `Run ${m}`}
            </button>
          ))}
        </div>
      </div>
      <pre id="probe-results" className="notice-view">{JSON.stringify(rows, null, 2)}</pre>
    </main>
  );
}
