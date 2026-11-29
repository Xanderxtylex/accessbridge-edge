"use client";

import { useEffect, useState } from "react";
import { probeDeviceModel } from "@/ai/capability";
import { prepareDeviceModel, providerFor } from "@/ai/firebase";
import { scorePlan } from "@/core/evalscore";
import type { SdkMode } from "@/core/router";
import { EVAL_CASES } from "@/fixtures/eval";
import type { DeviceMethod } from "@/core/sentences";
import { analyseWithMethod } from "@/workflow/analyse";

// ACCESSBRIDGE_DEV_PROBE — the eval route must never appear in a production build (scripts/scan-secrets.mjs).

interface Config {
  id: string;
  label: string;
  mode: SdkMode;
  method: DeviceMethod;
  cap?: number;
}

const CONFIGS: Config[] = [
  { id: "auto-single", label: "Auto, single-shot", mode: "prefer_on_device", method: "single" },
  { id: "auto-chunk600", label: "Auto, chunk mode, cap 600", mode: "prefer_on_device", method: "chunk", cap: 600 },
  { id: "auto-sentence", label: "Auto, sentence mode", mode: "prefer_on_device", method: "sentence" },
  { id: "auto-batch3", label: "Auto, sentence mode, 3 sentences per prompt", mode: "prefer_on_device", method: "batch" },
  { id: "device-single", label: "On device only, single-shot", mode: "only_on_device", method: "single" },
  { id: "device-c300", label: "On device only, chunked, cap 300", mode: "only_on_device", method: "chunk", cap: 300 },
  { id: "device-c900", label: "On device only, chunked, cap 900", mode: "only_on_device", method: "chunk", cap: 900 },
  { id: "cloud-single", label: "Cloud, single-shot (sends the synthetic notice to Google)", mode: "only_in_cloud", method: "single" },
];

interface Row {
  at: string;
  caseId: string;
  config: string;
  ok: boolean;
  errorCode?: string;
  chunks?: number;
  wallMs?: number;
  cloudRuns?: number;
  unturned?: number;
  chunkLatencyMs?: number[];
  totalMs?: number;
  failedChunks?: number;
  recall?: number;
  covered?: string;
  passRate?: number;
  tasks?: number;
  supported?: number;
  needsReview?: number;
  unsupported?: number;
  weakSupport?: number;
  originPerStep?: string[];
}

export function EvalRunner() {
  const [device, setDevice] = useState("checking…");
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>(["auto-single", "auto-chunk600", "auto-sentence"]);
  const [cases, setCases] = useState<string[]>(EVAL_CASES.map((c) => c.id));

  useEffect(() => {
    probeDeviceModel().then((d) => setDevice(`${d.status} — ${d.browser}`));
  }, []);

  const runOne = async (caseId: string, cfg: Config): Promise<Row> => {
    const c = EVAL_CASES.find((x) => x.id === caseId)!;
    const at = new Date().toISOString();
    const t0 = performance.now();
    const r = await analyseWithMethod(
      c.notice,
      providerFor(cfg.mode),
      { signal: new AbortController().signal, preference: cfg.mode === "only_in_cloud" ? "cloud_only" : "prefer_on_device" },
      cfg.method,
      cfg.cap,
    );
    const wallMs = Math.round(performance.now() - t0);
    if (!r.ok) return { at, caseId, config: cfg.id, ok: false, errorCode: r.code, wallMs };
    const s = scorePlan(c.notice, c.labels, r.plan);
    return {
      at,
      caseId,
      config: cfg.id,
      ok: true,
      chunks: r.chunks.length,
      wallMs,
      cloudRuns: r.runs.filter((x) => x.origin === "in_cloud").length,
      unturned: r.unturned?.length,
      chunkLatencyMs: r.runs.map((x) => x.latencyMs),
      totalMs: r.latencyMs,
      failedChunks: r.runs.filter((x) => x.error).length,
      recall: Number(s.recall.toFixed(3)),
      covered: `${s.covered}/${s.labels}`,
      passRate: Number(s.passRate.toFixed(3)),
      tasks: s.tasks,
      supported: s.supported,
      needsReview: s.needsReview,
      unsupported: s.unsupported,
      weakSupport: s.weakSupport,
      originPerStep: r.plan.tasks.map((t) => t.origin ?? "none"),
    };
  };

  const runAll = async () => {
    setBusy("Preparing the on-device model…");
    try {
      // Inside the click: the device model must be initialised from a user gesture.
      const modes = [...new Set(CONFIGS.filter((x) => selected.includes(x.id) && x.mode !== "only_in_cloud").map((x) => x.mode))];
      for (const m of modes) {
        await prepareDeviceModel(() => {}, m, "plan");
        await prepareDeviceModel(() => {}, m, "sentence");
        await prepareDeviceModel(() => {}, m, "batch");
      }
    } catch {
      /* rows will show the failure */
    }
    for (const caseId of cases)
      for (const cfg of CONFIGS.filter((x) => selected.includes(x.id))) {
        setBusy(`Running ${caseId} × ${cfg.id}…`);
        const row = await runOne(caseId, cfg);
        setRows((prev) => [...prev, row]);
      }
    setBusy(null);
  };

  const json = JSON.stringify({ device, rows }, null, 2);

  return (
    <main id="main" className="shell" data-testid="ACCESSBRIDGE_DEV_PROBE">
      <h1>Dev eval: single-shot vs chunk vs sentence mode (development builds only)</h1>
      <p>
        Synthetic, hand-labelled notices. Metadata only is shown and copied: no model output text. On-device model: <strong>{device}</strong>
      </p>
      <fieldset>
        <legend>Configurations</legend>
        {CONFIGS.map((c) => (
          <div className="field-row" key={c.id}>
            <input
              id={`cfg-${c.id}`}
              type="checkbox"
              checked={selected.includes(c.id)}
              onChange={(e) => setSelected((p) => (e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id)))}
            />
            <label htmlFor={`cfg-${c.id}`}>{c.label}</label>
          </div>
        ))}
      </fieldset>
      <fieldset>
        <legend>Notices</legend>
        {EVAL_CASES.map((c) => (
          <div className="field-row" key={c.id}>
            <input
              id={`case-${c.id}`}
              type="checkbox"
              checked={cases.includes(c.id)}
              onChange={(e) => setCases((p) => (e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id)))}
            />
            <label htmlFor={`case-${c.id}`}>{c.title}</label>
          </div>
        ))}
      </fieldset>
      <div className="toolbar" style={{ margin: "1rem 0" }}>
        <button type="button" className="btn" onClick={runAll} disabled={busy !== null}>
          Run selected
        </button>
        <button type="button" className="btn secondary" onClick={() => navigator.clipboard.writeText(json)} disabled={rows.length === 0}>
          Copy results (JSON)
        </button>
        <button type="button" className="btn secondary" onClick={() => setRows([])} disabled={busy !== null}>
          Clear
        </button>
      </div>
      <p role="status" aria-live="polite">{busy ?? `${rows.length} result(s).`}</p>
      <div style={{ overflowX: "auto" }}>
        <table>
          <caption className="sr-only">Eval results</caption>
          <thead>
            <tr>
              {["case", "config", "ok/error", "chunks", "per-chunk ms", "total ms", "wall ms", "cloud runs", "unturned", "recall", "pass rate", "tasks s/r/u", "weak quote", "origin per step"].map((h) => (
                <th key={h} scope="col">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{r.caseId}</td>
                <td>{r.config}</td>
                <td>{r.ok ? "ok" : r.errorCode}</td>
                <td>{r.chunks ?? ""}{r.failedChunks ? ` (${r.failedChunks} failed)` : ""}</td>
                <td>{r.chunkLatencyMs?.join(", ")}</td>
                <td>{r.totalMs}</td>
                <td>{r.wallMs}</td>
                <td>{r.cloudRuns}</td>
                <td>{r.unturned}</td>
                <td>{r.covered ? `${r.covered} (${r.recall})` : ""}</td>
                <td>{r.passRate}</td>
                <td>{r.ok ? `${r.supported}/${r.needsReview}/${r.unsupported}` : ""}</td>
                <td>{r.weakSupport}</td>
                <td>{r.originPerStep?.join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details>
        <summary>Raw JSON</summary>
        <pre style={{ whiteSpace: "pre-wrap" }}>{json}</pre>
      </details>
    </main>
  );
}
