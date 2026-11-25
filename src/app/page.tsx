import { AccessBridgeApp } from "./_components/AccessBridgeApp";

export default function Home() {
  return (
    <>
      <header className="shell" style={{ paddingBottom: 0 }}>
        <p style={{ margin: 0, fontWeight: 700 }}>AccessBridge AI</p>
        <h1>From information to independence</h1>
        <p>
          Paste a university notice. AccessBridge turns it into an ordered checklist and shows the exact sentence in your
          notice behind every step, so you can check it for yourself.
        </p>
      </header>
      <main id="main" className="shell" tabIndex={-1}>
        <AccessBridgeApp />
      </main>
      <footer className="shell" style={{ paddingTop: 0 }}>
        <p className="help">
          AI output is a proposal, not verified truth. AccessBridge checks that each step&apos;s quote appears in your
          notice and that its dates and amounts match that quote. It cannot tell you the notice itself is right.
          Confirm important deadlines with the issuing office. Your notice is not stored.
        </p>
      </footer>
    </>
  );
}
