"use client";

import { useEffect, useState } from "react";

type Size = "normal" | "large" | "xlarge";
type Contrast = "normal" | "high";
const KEY = "accessbridge.display.v1"; // display preferences only; never notice content

export function DisplaySettings() {
  const [size, setSize] = useState<Size>("normal");
  const [contrast, setContrast] = useState<Contrast>("normal");

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { size?: Size; contrast?: Contrast };
      if (saved.size) setSize(saved.size); // eslint-disable-line react-hooks/set-state-in-effect
      if (saved.contrast) setContrast(saved.contrast);
      else if (window.matchMedia("(prefers-contrast: more)").matches) setContrast("high");
    } catch {
      /* storage unavailable: keep defaults */
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.textSize = size;
    document.documentElement.dataset.contrast = contrast;
    try {
      localStorage.setItem(KEY, JSON.stringify({ size, contrast }));
    } catch {
      /* ignore */
    }
  }, [size, contrast]);

  return (
    <section aria-labelledby="display-h" className="card">
      <h2 id="display-h" style={{ marginTop: 0 }}>Display</h2>
      <div className="toolbar">
        <label htmlFor="text-size" style={{ fontWeight: 700 }}>Text size</label>
        <select id="text-size" value={size} onChange={(e) => setSize(e.target.value as Size)} style={{ width: "auto" }}>
          <option value="normal">Normal</option>
          <option value="large">Large</option>
          <option value="xlarge">Extra large</option>
        </select>
        <div className="field-row" style={{ margin: 0 }}>
          <input id="contrast" type="checkbox" checked={contrast === "high"} onChange={(e) => setContrast(e.target.checked ? "high" : "normal")} />
          <label htmlFor="contrast">High contrast (black background)</label>
        </div>
      </div>
    </section>
  );
}
