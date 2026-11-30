import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type V = { name: string; lang: string; localService: boolean; default: boolean };
const ZIRA: V = { name: "Microsoft Zira", lang: "en-US", localService: true, default: false };
const DAVID: V = { name: "Microsoft David", lang: "en-US", localService: true, default: true };
const GOOGLE_US: V = { name: "Google US English", lang: "en-US", localService: false, default: false };
const HEDDA: V = { name: "Microsoft Hedda", lang: "de-DE", localService: true, default: false };
const GOOGLE_DE: V = { name: "Google Deutsch", lang: "de-DE", localService: false, default: false };

/** A speechSynthesis stub that, like Chrome/Edge on Windows, returns [] until "voiceschanged" fires. */
function stubEngine(voicesLater: V[], delayMs: number | null) {
  let voices: V[] = [];
  const target = new EventTarget();
  const spoken: string[] = [];
  const engine = {
    getVoices: () => voices,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    cancel: vi.fn(),
    speak: (u: { text: string }) => spoken.push(u.text),
  };
  if (delayMs !== null)
    setTimeout(() => {
      voices = voicesLater;
      target.dispatchEvent(new Event("voiceschanged"));
    }, delayMs);
  vi.stubGlobal("speechSynthesis", engine);
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      text: string;
      voice: unknown = null;
      lang = "";
      rate = 1;
      onend: (() => void) | null = null;
      constructor(t: string) {
        this.text = t;
      }
    },
  );
  return { spoken };
}

describe("speech: voices that load late (Chrome/Edge on Windows)", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("waits for voiceschanged, then speaks with a local English voice", async () => {
    const { spoken } = stubEngine([GOOGLE_US, ZIRA, DAVID], 300);
    const { speakWhenReady, pickVoice } = await import("@/app/_components/speech");
    expect(pickVoice().info.available).toBe(false); // the bug: synchronous read sees no voices
    const p = speakWhenReady(["Step 1"]);
    await vi.advanceTimersByTimeAsync(300);
    const info = await p;
    expect(info).toEqual({ available: true, local: true, name: "Microsoft David" });
    expect(spoken).toEqual(["Step 1"]);
  });

  it("reports no voice only after the 2 s wait, when the list is still empty", async () => {
    const { spoken } = stubEngine([], null);
    const { speakWhenReady } = await import("@/app/_components/speech");
    let settled = false;
    const p = speakWhenReady(["Step 1"]).then((i) => ((settled = true), i));
    await vi.advanceTimersByTimeAsync(1900);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(await p).toEqual({ available: false, local: false, name: null });
    expect(spoken).toEqual([]);
  });

  it("drops a request that went stale while voices loaded", async () => {
    const { spoken } = stubEngine([ZIRA], 100);
    const { speakWhenReady } = await import("@/app/_components/speech");
    let wanted = true;
    const p = speakWhenReady(["old"], 1, undefined, () => wanted);
    wanted = false;
    await vi.advanceTimersByTimeAsync(100);
    expect(await p).toBeNull();
    expect(spoken).toEqual([]);
  });
});

describe("chooseVoice", () => {
  it("prefers local English, default first", async () => {
    const { chooseVoice } = await import("@/app/_components/speech");
    expect(chooseVoice([GOOGLE_US, ZIRA, DAVID], false)?.name).toBe("Microsoft David");
    expect(chooseVoice([GOOGLE_US, ZIRA], false)?.name).toBe("Microsoft Zira");
  });
  it("falls back to any available voice instead of none", async () => {
    const { chooseVoice } = await import("@/app/_components/speech");
    expect(chooseVoice([GOOGLE_US], false)?.name).toBe("Google US English");
    expect(chooseVoice([GOOGLE_DE, HEDDA], false)?.name).toBe("Microsoft Hedda");
    expect(chooseVoice([GOOGLE_DE], false)?.name).toBe("Google Deutsch");
    expect(chooseVoice([], false)).toBeNull();
  });
  it("offline: only local voices", async () => {
    const { chooseVoice } = await import("@/app/_components/speech");
    expect(chooseVoice([GOOGLE_US, HEDDA], true)?.name).toBe("Microsoft Hedda");
    expect(chooseVoice([GOOGLE_US, GOOGLE_DE], true)).toBeNull();
  });
});
