import type { Metadata } from "next";
import { TopBar } from "../_components/TopBar";
import { Workspace } from "../_components/Workspace";

export const metadata: Metadata = { title: "Your notice — AccessBridge" };

/** The workspace: where all the work happens. The installed app opens here. */
export default function AppPage() {
  return (
    <>
      <TopBar home="/" />
      <main id="main" className="column" tabIndex={-1} style={{ paddingTop: "var(--s-6)", paddingBottom: "var(--s-8)" }}>
        <Workspace />
      </main>
    </>
  );
}
