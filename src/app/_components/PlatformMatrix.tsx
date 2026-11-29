/**
 * "Where it runs": honest platform status. Server component (no client JS).
 * Update a row's status ONLY when that platform is built and tested (docs/engineering/EVIDENCE_REGISTER.md).
 */
type Status = "available" | "in_development";

const ROWS: { where: string; ai: string; offline: string; status: Status }[] = [
  {
    where: "Chrome on a computer with its built-in model",
    ai: "On this device (Chrome's built-in Gemini Nano, through Firebase AI Logic). The cloud is used only if you allow it.",
    offline: "Full checklist on this device",
    status: "available",
  },
  {
    where: "Other browsers and phones (web app, installable)",
    ai: "Google Gemini in the cloud through Firebase AI Logic, only after you agree to send the notice",
    offline: "Basic mode: key facts found by code, local text recognition, read aloud; saved items wait for a connection",
    status: "available",
  },
  { where: "Android app", ai: "Firebase AI Logic hybrid: on the phone where supported, cloud with consent", offline: "Planned", status: "in_development" },
  { where: "iPhone", ai: "Web app today; a native app is planned", offline: "Web app offline features", status: "in_development" },
  { where: "WhatsApp", ai: "Forward a notice and get the checked checklist back (cloud)", offline: "Not applicable", status: "in_development" },
];

const LABEL: Record<Status, string> = { available: "Available now", in_development: "In development" };

export function PlatformMatrix() {
  return (
    <section aria-labelledby="where-h" className="card">
      <h2 id="where-h" style={{ marginTop: 0 }}>
        Where it runs
      </h2>
      <ul className="platforms">
        {ROWS.map((r) => (
          <li key={r.where} className="platform">
            <h3>{r.where}</h3>
            <p className="status">
              <span className={`badge ${r.status === "available" ? "ok" : "info"}`}>
                <span aria-hidden="true">{r.status === "available" ? "✓ " : "… "}</span>
                {LABEL[r.status]}
              </span>
            </p>
            <dl>
              <dt>Where the AI runs</dt>
              <dd>{r.ai}</dd>
              <dt>With no connection</dt>
              <dd>{r.offline}</dd>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}
