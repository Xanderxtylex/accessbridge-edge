"use client";

/**
 * Base components. Styling comes from classes in globals.css, which use tokens only. No user-facing literals here:
 * labels arrive as props (from src/app/copy.ts).
 */
import {
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { C } from "../copy";

/* ---------- Button ---------- */
type Variant = "primary" | "secondary" | "quiet";
export function Button({
  variant = "secondary",
  large,
  block,
  className,
  ref,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; large?: boolean; block?: boolean; ref?: Ref<HTMLButtonElement> }) {
  const cls = [
    "btn",
    variant === "secondary" && "btn-secondary",
    variant === "quiet" && "btn-quiet",
    large && "btn-lg",
    variant === "primary" && "btn-primary-touch",
    block && "btn-block",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return <button type="button" ref={ref} className={cls} data-variant={variant} {...rest} />;
}

/* ---------- Chip and status ---------- */
export function Chip({ children }: { children: ReactNode }) {
  return <span className="chip">{children}</span>;
}

export type StatusKind = "found" | "check" | "missing";
const ICON: Record<StatusKind, string> = { found: "✓", check: "!", missing: "✕" };
/** Status is always an icon AND a word; colour is never the only signal. */
export function Status({ kind, children }: { kind: StatusKind; children: ReactNode }) {
  return (
    <span className={`status status-${kind}`}>
      <span className="status-icon" aria-hidden="true">
        {ICON[kind]}
      </span>
      {children}
    </span>
  );
}

/* ---------- Disclosure: chevron plus "Show"/"Hide" words ---------- */
export function Disclosure({ summary, children, open, id }: { summary: ReactNode; children: ReactNode; open?: boolean; id?: string }) {
  return (
    <details className="disclosure" open={open} id={id}>
      <summary>
        <span className="when-closed">{C.common.show}</span>
        <span className="when-open">{C.common.hide}</span>
        <span>{summary}</span>
      </summary>
      <div className="disclosure-body">{children}</div>
    </details>
  );
}

/* ---------- Dialog: modal, traps focus, Escape closes, focus returns ---------- */
export function Dialog({ title, children, onClose, actions }: { title: string; children: ReactNode; onClose: () => void; actions: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    // Focus the title, so the question is announced first and no action (such as "Send") is pre-selected.
    ref.current?.querySelector<HTMLElement>("h2")?.focus();
    return () => before?.focus?.();
  }, []);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !ref.current) return;
    const items = [...ref.current.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), [href]")];
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  return (
    <div className="dialog-backdrop" onKeyDown={onKey}>
      <div ref={ref} className="dialog stack" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId} tabIndex={-1}>
          {title}
        </h2>
        {children}
        <div className="row">{actions}</div>
      </div>
    </div>
  );
}

/* ---------- Toast ---------- */
export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, 3500);
    return () => clearTimeout(t);
  }, [message, onDone]);
  return (
    <div role="status" aria-live="polite">
      {message && <div className="toast">{message}</div>}
    </div>
  );
}

/* ---------- Tabs (ARIA, arrow keys, Home/End) ---------- */
export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
  children,
}: {
  label: string;
  tabs: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  children: ReactNode;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const move = (e: KeyboardEvent, i: number) => {
    const n = tabs.length;
    const to = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    onChange(tabs[to].id);
    refs.current[tabs[to].id]?.focus();
  };
  return (
    <div>
      <div role="tablist" aria-label={label} className="tabs">
        {tabs.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[t.id] = el;
            }}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            className="tab"
            aria-selected={value === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={value === t.id ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => move(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${value}`} aria-labelledby={`tab-${value}`} className="tabpanel">
        {children}
      </div>
    </div>
  );
}

/* ---------- Segmented control (a radio group) ---------- */
export function Segmented<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  describedBy,
}: {
  legend: string;
  name: string;
  options: { id: T; label: string; title: string }[];
  value: T;
  onChange: (v: T) => void;
  describedBy?: string;
}) {
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0 }} aria-describedby={describedBy}>
      <legend className="label">{legend}</legend>
      <div className="segmented">
        {options.map((o) => (
          <label key={o.id}>
            <input type="radio" id={`${name}-${o.id}`} name={name} checked={value === o.id} onChange={() => onChange(o.id)} aria-label={o.title} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/* ---------- Drop zone that becomes a file card ---------- */
export function DropZone({
  accept,
  dropLabel,
  chooseLabel,
  extra,
  file,
  onFile,
  onRemove,
  disabled,
}: {
  accept: string;
  dropLabel: string;
  chooseLabel: string;
  extra?: ReactNode;
  file: { name: string; size: number } | null;
  onFile: (f: File) => void;
  onRemove: () => void;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  if (file)
    return (
      <div className="filecard">
        <span>
          <strong>{file.name}</strong> <span className="muted small">{formatSize(file.size)}</span>
        </span>
        <Button variant="quiet" onClick={onRemove}>
          {C.workspace.remove}
        </Button>
      </div>
    );
  return (
    <div
      className="dropzone"
      data-over={over}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files[0];
        if (f) onFile(f);
      }}
    >
      <p className="muted">{dropLabel}</p>
      <p className="muted small">{C.workspace.drop.or}</p>
      <div className="row" style={{ justifyContent: "center" }}>
        <Button onClick={() => input.current?.click()} disabled={disabled}>
          {chooseLabel}
        </Button>
        {extra}
      </div>
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function formatSize(bytes: number): string {
  return bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`;
}
