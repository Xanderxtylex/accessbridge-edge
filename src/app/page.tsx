import Link from "next/link";
import { C } from "./copy";
import { TopBar } from "./_components/TopBar";

/**
 * Landing page: server-rendered, minimal client JS (only the top bar). Explains the product and sends people into /app.
 * "Use it anywhere": a status changes only when that platform is built and tested (docs/engineering/EVIDENCE_REGISTER.md).
 */
type Status = "available" | "testing" | "planned";
const STATUS_TEXT: Record<Status, string> = { available: C.landing.available, testing: C.landing.testing, planned: C.landing.planned };

const PLATFORMS: { name: string; line: string; status: Status }[] = [
  { name: "Web", line: "Any modern browser. With Chrome's built-in AI, your notice stays on your computer.", status: "available" },
  { name: "Phones", line: "Install the web app from your browser's menu or Add to Home Screen.", status: "testing" },
  { name: "Android app", line: "A native app using the phone's own AI where it has it.", status: "planned" },
  { name: "iPhone app", line: "A native app for iPhone.", status: "planned" },
  { name: "WhatsApp", line: "Forward a notice and get your checklist back.", status: "planned" },
];

export default function Landing() {
  return (
    <>
      <TopBar home="/" />
      <main id="main" tabIndex={-1}>
        <div className="page">
          <section className="hero stack" aria-labelledby="hero-h">
            <h1 id="hero-h">{C.landing.title}</h1>
            <p className="lede">{C.landing.subtitle}</p>
            <div className="row">
              <Link href="/app" className="btn btn-lg">
                {C.landing.open}
              </Link>
              <Link href="/app?sample=flyer" className="btn btn-lg btn-secondary">
                {C.landing.trySample}
              </Link>
            </div>
          </section>

          <section className="section stack-sm measure" aria-labelledby="problem-h">
            <h2 id="problem-h">{C.landing.problemTitle}</h2>
            <p className="muted">{C.landing.problem}</p>
          </section>

          <section className="section stack" aria-labelledby="how-h">
            <h2 id="how-h">{C.landing.howTitle}</h2>
            <ol className="three">
              {C.landing.how.map((h, i) => (
                <li key={h.title} className="stack-sm">
                  <h3>
                    <span className="muted">{i + 1}. </span>
                    {h.title}
                  </h3>
                  <p className="muted">{h.text}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className="section">
            <ul className="three two">
              <li className="stack-sm">
                <h2>{C.landing.privateTitle}</h2>
                <p className="muted">{C.landing.private}</p>
              </li>
              <li className="stack-sm">
                <h2>{C.landing.offlineTitle}</h2>
                <p className="muted">{C.landing.offline}</p>
              </li>
            </ul>
          </section>

          <section className="section stack-sm" aria-labelledby="anywhere-h">
            <h2 id="anywhere-h">{C.landing.anywhereTitle}</h2>
            <ul className="platform-list">
              {PLATFORMS.map((p) => (
                <li key={p.name}>
                  <strong>{p.name}</strong>
                  <span className="muted">{p.line}</span>
                  <span className="chip">{STATUS_TEXT[p.status]}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
      <footer className="site-footer">
        <div className="page row" style={{ justifyContent: "space-between" }}>
          <p className="muted small">{C.landing.footer}</p>
          <Link href="/how-we-check" className="btn btn-quiet">
            {C.common.howWeCheck}
          </Link>
        </div>
      </footer>
    </>
  );
}
