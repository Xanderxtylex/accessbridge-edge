import { AccessBridgeApp } from "./_components/AccessBridgeApp";
import { PlatformMatrix } from "./_components/PlatformMatrix";

export default function Home() {
  return (
    <>
      <header className="shell hero" style={{ paddingBottom: 0 }}>
        <p className="eyebrow">AccessBridge Edge</p>
        <h1>From information to independence</h1>
        <p className="lede">
          Turn any notice (a school letter, a council notice, a flyer shared on WhatsApp) into steps you can hear, with the exact
          sentence behind every step so you can check it yourself. It runs on your own device whenever it can, even offline.
        </p>
        <ol className="how" aria-label="How it works">
          <li>
            <strong>Give it the notice.</strong> Paste text, take a photo, or open a PDF or voice note.
          </li>
          <li>
            <strong>AI proposes the steps.</strong> On this device first. The cloud is used only if you agree.
          </li>
          <li>
            <strong>Code checks every step</strong> against your notice and shows its source. Nothing is marked as checked unless the
            source is found.
          </li>
        </ol>
      </header>
      <main id="main" className="shell" tabIndex={-1}>
        <AccessBridgeApp />
      </main>
      <div className="shell" style={{ paddingTop: 0 }}>
        <PlatformMatrix />
      </div>
      <footer className="shell" style={{ paddingTop: 0 }}>
        <p className="help">
          AI output is a proposal, not established fact. AccessBridge shows whether each step&apos;s quote is in your notice and whether
          the dates, amounts and links in the step fit that quote. It cannot tell you whether the AI read the notice well, or whether
          the notice itself is right. Ask the issuer about anything important. Your notice is not stored.
        </p>
      </footer>
    </>
  );
}
