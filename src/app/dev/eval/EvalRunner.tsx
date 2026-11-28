"use client";

import { useEffect, useState } from "react";
import { probeDeviceModel } from "@/ai/capability";
import { prepareDeviceModel, providerFor } from "@/ai/firebase";
import { scorePlan } from "@/core/evalscore";
import type { SdkMode } from "@/core/router";
import { EVAL_CASES } from "@/fixtures/eval";
import { analyseNotice } from "@/workflow/analyse";

// ACCESSBRIDGE_DEV_PROBE — the eval route must never appear in a production build (scripts/scan-secrets.mjs).

interface Config {
  id: string;
  label: string;
  mode: SdkMode;
  cap?: number;
}

const CONFIGS: Config[] = [
  { id: "device-single", label: "On device, single-shot", mode: "only_on_device" },
  { id: "device-c300", label: "On device, chunked, cap 300", mode: "only_on_device", cap: 300 },
  { id: "device-c600", label: "On device, chunked, cap 600", mode: "only_on_device", cap: 600 },
  { id: "device-c900", label: "On device, chunked, cap 900", mode: "only_on_device", cap: 900 },
  { id: "cloud-single", label: "Cloud, single-shot (sends the synthetic notice to Google)", mode: "only_in_cloud" },
];

interface Row {
  at: string;
  caseId: string;
  config: string;
  ok: boolean;
  errorCode?: string;
  chunks?: number;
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
  const [selected, setSelected] = useState<string[]>(["device-single", "device-c300", "device-c600", "device-c900"]);
  const [cases, setCases] = useState<string[]>(EVAL_CASES.map((c) => c.id));

  useEffect(() => {
    probeDeviceModel().then((d) => setDevice(`${d.status} — ${d.browser}`));
  }, []);

  const runOne = async (caseId: string, cfg: Config): Promise<Row> => {
    const c = EVAL_CASES.find((x) => x.id === caseId)!;
    const at = new Date().toISOString();
    const r = await analyseNotice(
      c.notice,
      providerFor(cfg.mode),
      { signal: new AbortController().signal, preference: cfg.mode === "only_in_cloud" ? "cloud_only" : "prefer_on_device" },
      cfg.cap,
    );
    if (!r.ok) return { at, caseId, config: cfg.id, ok: false, errorCode: r.code };
    const s = scorePlan(c.notice, c.labels, r.plan);
    return {
      at,
      caseId,
      config: cfg.id,
      ok: true,
      chunks: r.chunks.length,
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
      await prepareDeviceModel(() => {}, "only_on_device");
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
      <h1>Dev eval: single-shot vs chunked (development builds only)</h1>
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
              {["case", "config", "ok/error", "chunks", "per-chunk ms", "total ms", "recall", "pass rate", "tasks s/r/u", "weak quote", "origin per step"].map((h) => (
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
