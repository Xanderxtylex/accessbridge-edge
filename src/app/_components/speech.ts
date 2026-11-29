/**
 * Read aloud with the browser's speechSynthesis. Voices marked localService run on this device (and offline);
 * remote voices may send text to a speech service, so local English voices are always preferred.
 */
export interface VoiceInfo {
  available: boolean;
  local: boolean;
  name: string | null;
}

export function pickVoice(): { voice: SpeechSynthesisVoice | null; info: VoiceInfo } {
  if (typeof speechSynthesis === "undefined") return { voice: null, info: { available: false, local: false, name: null } };
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
  const local = voices.find((v) => v.localService && v.default) ?? voices.find((v) => v.localService);
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const voice = local ?? (offline ? null : voices[0] ?? null);
  return { voice, info: { available: voice !== null, local: !!voice?.localService, name: voice?.name ?? null } };
}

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

export const stopSpeaking = () => typeof speechSynthesis !== "undefined" && speechSynthesis.cancel();
