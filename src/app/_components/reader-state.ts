/**
 * Read-aloud state, pure (unit-tested). Item 0 is the summary; items 1..N are the steps.
 * `nonce` changes whenever speech must (re)start, so the view can speak exactly once per change.
 */
export interface ReaderState {
  index: number;
  playing: boolean;
  rate: number;
  total: number;
  started: boolean;
  nonce: number;
}

export type ReaderAction =
  | { type: "start" }
  | { type: "toggle" }
  | { type: "next" }
  | { type: "prev" }
  | { type: "repeat" }
  | { type: "goto"; index: number }
  | { type: "ended" }
  | { type: "rate"; delta: number }
  | { type: "stop" };

export const RATES = [0.75, 1, 1.25, 1.5, 1.75] as const;

export const initialReader = (total: number): ReaderState => ({ index: 0, playing: false, rate: 1, total, started: false, nonce: 0 });

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function readerReducer(s: ReaderState, a: ReaderAction): ReaderState {
  const play = (index: number): ReaderState => ({ ...s, index: clamp(index, 0, s.total - 1), playing: true, started: true, nonce: s.nonce + 1 });
  switch (a.type) {
    case "start":
      return play(0);
    case "toggle":
      return s.playing ? { ...s, playing: false, nonce: s.nonce + 1 } : play(s.index);
    case "next":
      return play(s.index + 1);
    case "prev":
      return play(s.index - 1);
    case "repeat":
      return play(s.index);
    case "goto":
      return play(a.index);
    case "ended":
      // Continue through the list; stop after the last item.
      return s.index < s.total - 1 ? play(s.index + 1) : { ...s, playing: false };
    case "rate": {
      const i = RATES.indexOf(s.rate as (typeof RATES)[number]);
      const rate = RATES[clamp((i < 0 ? 1 : i) + a.delta, 0, RATES.length - 1)];
      return s.playing ? { ...s, rate, nonce: s.nonce + 1 } : { ...s, rate };
    }
    case "stop":
      return { ...s, playing: false, nonce: s.nonce + 1 };
  }
}

/** Alt+Shift shortcuts: NVDA/JAWS browse mode uses single letters, which these never are; Chrome uses Alt+Shift+I/T/B/A. */
export const SHORTCUTS: { code: string; key: string; action: ReaderAction }[] = [
  { code: "KeyK", key: "Alt+Shift+K", action: { type: "toggle" } },
  { code: "KeyJ", key: "Alt+Shift+J", action: { type: "prev" } },
  { code: "KeyL", key: "Alt+Shift+L", action: { type: "next" } },
  { code: "KeyR", key: "Alt+Shift+R", action: { type: "repeat" } },
  { code: "Comma", key: "Alt+Shift+,", action: { type: "rate", delta: -1 } },
  { code: "Period", key: "Alt+Shift+.", action: { type: "rate", delta: 1 } },
];
