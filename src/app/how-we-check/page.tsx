import type { Metadata } from "next";
import Link from "next/link";
import { C } from "../copy";
import { SHORTCUTS } from "../_components/reader-state";

export const metadata: Metadata = { title: `${C.howWeCheck.title} — AccessBridge` };

export default function HowWeCheck() {
  return (
    <main id="main" className="column stack" tabIndex={-1} style={{ paddingTop: "var(--s-7)", paddingBottom: "var(--s-8)" }}>
      <div className="title-block">
        <h1>{C.howWeCheck.title}</h1>
        <p className="muted">{C.howWeCheck.intro}</p>
      </div>
      <ul className="stack-sm">
        {C.howWeCheck.points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <details className="disclosure">
        <summary>
          <span className="when-closed">{C.common.show}</span>
          <span className="when-open">{C.common.hide}</span>
          <span>{C.reader.shortcutsTitle}</span>
        </summary>
        <div className="disclosure-body stack-sm">
          <p className="muted small">{C.reader.shortcutsHelp}</p>
          <dl className="stack-sm">
            {SHORTCUTS.map((sc) => {
              const name =
                sc.action.type === "rate"
                  ? sc.action.delta < 0
                    ? C.reader.shortcutNames.slower
                    : C.reader.shortcutNames.faster
                  : C.reader.shortcutNames[sc.action.type as "toggle" | "prev" | "next" | "repeat"];
              return (
                <div key={sc.code} className="row">
                  <dt>
                    <kbd>{sc.key}</kbd>
                  </dt>
                  <dd style={{ margin: 0 }}>{name}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      </details>
      <p>
        <Link href="/app" className="btn">
          {C.howWeCheck.back}
        </Link>
      </p>
    </main>
  );
}
