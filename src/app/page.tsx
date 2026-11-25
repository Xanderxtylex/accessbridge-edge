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
          AI output is a proposal, not established fact. AccessBridge shows whether each step&apos;s quote is in your
          notice and whether the dates, amounts and links in the step fit that quote. It cannot tell you whether the
          AI read the notice well, or whether the notice itself is right. Ask the issuing office about anything important.
          Your notice is not stored.
        </p>
      </footer>
    </>
  );
}
