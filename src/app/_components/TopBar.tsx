"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { BRAND, C } from "../copy";
import { OfflineReading } from "./OfflineReading";

type Size = "normal" | "large" | "xlarge";
const KEY = "accessbridge.display.v1"; // display preferences only; never notice content

/** Slim header: brand, "Display" menu (text size, high contrast, reduced motion) and "Help". */
export function TopBar({ home = "/" }: { home?: string }) {
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState<Size>("normal");
  const [contrast, setContrast] = useState(false);
  const [motion, setMotion] = useState(false);
  const panelId = useId();

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { size?: Size; contrast?: "high" | "normal"; motion?: "reduced" | "full" };
      if (s.size) setSize(s.size); // eslint-disable-line react-hooks/set-state-in-effect
      setContrast(s.contrast ? s.contrast === "high" : window.matchMedia("(prefers-contrast: more)").matches);
      setMotion(s.motion === "reduced");
    } catch {
      /* storage unavailable */
    }
  }, []);

  useEffect(() => {
    const d = document.documentElement.dataset;
    d.textSize = size;
    d.contrast = contrast ? "high" : "normal";
    d.motion = motion ? "reduced" : "full";
    try {
      localStorage.setItem(KEY, JSON.stringify({ size, contrast: d.contrast, motion: d.motion }));
    } catch {
      /* ignore */
    }
  }, [size, contrast, motion]);

  return (
    <header className="topbar">
      <div className="column topbar-inner" style={{ maxWidth: "var(--width-landing)" }}>
        <Link href={home} className="brand">
          {/* Decorative: the wordmark beside it names the link. */}
          <Image src="/icons/icon-192.png" alt="" width={28} height={28} className="brand-icon" />
          {BRAND}
        </Link>
        <nav aria-label={C.common.menu}>
          <button type="button" className="btn btn-quiet nav-btn" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
            {C.common.display}
            <span aria-hidden="true" className="chevron" data-open={open}>
              ›
            </span>
          </button>
          <Link href="/how-we-check" className="btn btn-quiet nav-btn">
            {C.common.help}
          </Link>
        </nav>
      </div>
      {open && (
        <div id={panelId} className="column" style={{ paddingBottom: "var(--s-4)" }}>
          <div className="card stack-sm">
            <div>
              <label className="label" htmlFor="text-size">
                {C.common.textSize}
              </label>
              <select id="text-size" value={size} onChange={(e) => setSize(e.target.value as Size)}>
                <option value="normal">{C.common.sizes.normal}</option>
                <option value="large">{C.common.sizes.large}</option>
                <option value="xlarge">{C.common.sizes.xlarge}</option>
              </select>
            </div>
            <label className="check">
              <input type="checkbox" checked={contrast} onChange={(e) => setContrast(e.target.checked)} />
              {C.common.highContrast}
            </label>
            <label className="check">
              <input type="checkbox" checked={motion} onChange={(e) => setMotion(e.target.checked)} />
              {C.common.reducedMotion}
            </label>
            <OfflineReading />
          </div>
        </div>
      )}
    </header>
  );
}
