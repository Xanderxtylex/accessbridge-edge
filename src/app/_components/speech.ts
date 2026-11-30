/**
 * Read aloud with the browser's speechSynthesis. Voices marked localService run on this device (and offline);
 * remote voices may send text to a speech service, so local English voices are always preferred.
 *
 * Chrome and Edge return an EMPTY voice list until the "voiceschanged" event fires (measured 30 Nov 2026 in
 * Chrome 158 on Windows: 0 voices at first, 22 after the event). So voices are loaded asynchronously: wait for the
 * event (up to 2 s), and nudge the engine again on the first click or key press. "No speech voice" is reported
 * only if the list is still empty after waiting.
 */
export interface VoiceInfo {
  available: boolean;
  local: boolean;
  name: string | null;
}

type VoiceLike = Pick<SpeechSynthesisVoice, "lang" | "localService" | "default" | "name">;

const hasSpeech = () => typeof speechSynthesis !== "undefined";

/**
 * Choose a voice. Order: local English (default first), then any English voice when online, then any local voice,
 * then any voice when online. Offline, only local voices are used (remote voices need a connection).
 */
export function chooseVoice<V extends VoiceLike>(all: readonly V[], offline: boolean): V | null {
  const en = all.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const local = (vs: readonly V[]) => vs.find((v) => v.localService && v.default) ?? vs.find((v) => v.localService);
  return local(en) ?? (offline ? null : en[0]) ?? local(all) ?? (offline ? null : all[0]) ?? null;
}

const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

let pending: Promise<SpeechSynthesisVoice[]> | null = null;

/** Resolves with the voice list, waiting for "voiceschanged" (up to `timeoutMs`) if the list starts empty. */
export function loadVoices(timeoutMs = 2000): Promise<SpeechSynthesisVoice[]> {
  if (!hasSpeech()) return Promise.resolve([]);
  const now = speechSynthesis.getVoices();
  if (now.length) return Promise.resolve(now);
  if (pending) return pending;
  pending = new Promise<SpeechSynthesisVoice[]>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      speechSynthesis.removeEventListener?.("voiceschanged", done);
      pending = null;
      resolve(speechSynthesis.getVoices());
    };
    const timer = setTimeout(done, timeoutMs);
    speechSynthesis.addEventListener?.("voiceschanged", done);
  });
  return pending;
}

/** Start loading voices early, and again on the first user gesture (some engines load voices only after one). */
export function primeVoices() {
  if (!hasSpeech() || typeof document === "undefined") return;
  void loadVoices();
  const nudge = () => {
    if (!speechSynthesis.getVoices().length) void loadVoices();
  };
  document.addEventListener("pointerdown", nudge, { once: true, capture: true });
  document.addEventListener("keydown", nudge, { once: true, capture: true });
}
if (typeof window !== "undefined") primeVoices();

export function pickVoice(): { voice: SpeechSynthesisVoice | null; info: VoiceInfo } {
  if (!hasSpeech()) return { voice: null, info: { available: false, local: false, name: null } };
  const voice = chooseVoice(speechSynthesis.getVoices(), isOffline());
  return { voice, info: { available: voice !== null, local: !!voice?.localService, name: voice?.name ?? null } };
}

/** Speak now with the voices already loaded. Prefer `speakWhenReady` from user actions. */
export function speak(lines: string[], rate = 1, onEnd?: () => void): VoiceInfo {
  const { voice, info } = pickVoice();
  if (!voice) return info;
  try {
    speechSynthesis.cancel();
    lines.forEach((line, i) => {
      const u = new SpeechSynthesisUtterance(line);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = rate;
      if (i === lines.length - 1 && onEnd) u.onend = onEnd;
      speechSynthesis.speak(u);
    });
  } catch {
    // A broken speech engine must never break the checklist: report "no voice" instead.
    return { available: false, local: false, name: null };
  }
  return info;
}

/** Wait for the voice list (up to 2 s), then speak. `stillWanted` lets a caller drop a request that went stale. */
export function speakWhenReady(lines: string[], rate = 1, onEnd?: () => void, stillWanted: () => boolean = () => true): Promise<VoiceInfo | null> {
  // Voices already loaded: speak synchronously, exactly as before (keeps the user gesture and the timing).
  if (hasSpeech() && speechSynthesis.getVoices().length) return Promise.resolve(speak(lines, rate, onEnd));
  return loadVoices().then(() => (stillWanted() ? speak(lines, rate, onEnd) : null));
}

export const stopSpeaking = () => hasSpeech() && speechSynthesis.cancel();
