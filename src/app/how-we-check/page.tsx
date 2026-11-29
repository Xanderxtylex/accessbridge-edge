import type { Metadata } from "next";
import Link from "next/link";
import { C } from "../copy";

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
      <p>
        <Link href="/app" className="btn">
          {C.howWeCheck.back}
        </Link>
      </p>
    </main>
  );
}
