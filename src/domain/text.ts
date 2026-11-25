/**
 * Text normalisation with an offset map back to the original string, so a
 * quote located in normalised text can be highlighted in the user's notice.
 */

export interface NormalizedText {
  /** Lower-cased, NFKC-normalised, whitespace-collapsed text. */
  text: string;
  /** For each normalised char, the start index in the original string. */
  starts: number[];
  /** For each normalised char, the exclusive end index in the original string. */
  ends: number[];
}

const ZERO_WIDTH = /[\u200B-\u200D\u2060\uFEFF]/;

function mapChar(ch: string): string {
  if (/[‘’‛′`´]/.test(ch)) return "'";
  if (/[“”‟″]/.test(ch)) return '"';
  if (/[‐-―−]/.test(ch)) return "-";
  return ch;
}

export function normalizeWithMap(original: string): NormalizedText {
  let out = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let i = 0;
  let lastWasSpace = true; // trims leading whitespace
  for (const ch of original) {
    const len = ch.length;
    const idx = i;
    i += len;
    if (ZERO_WIDTH.test(ch)) continue;
    const folded = mapChar(ch.normalize("NFKC")).toLowerCase();
    for (const c of folded) {
      if (/\s/.test(c)) {
        if (lastWasSpace) {
          // extend the previous space's end so spans stay contiguous
          if (ends.length > 0 && out.endsWith(" ")) ends[ends.length - 1] = idx + len;
          continue;
        }
        out += " ";
        starts.push(idx);
        ends.push(idx + len);
        lastWasSpace = true;
      } else {
        out += c;
        starts.push(idx);
        ends.push(idx + len);
        lastWasSpace = false;
      }
    }
  }
  if (out.endsWith(" ")) {
    out = out.slice(0, -1);
    starts.pop();
    ends.pop();
  }
  return { text: out, starts, ends };
}

export function normalizeSimple(s: string): string {
  return normalizeWithMap(s).text;
}

/** Original-string span for a [start,end) range in normalised text. */
export function toOriginalSpan(
  n: NormalizedText,
  start: number,
  end: number,
): { start: number; end: number } {
  return { start: n.starts[start] ?? 0, end: n.ends[end - 1] ?? n.ends[n.ends.length - 1] ?? 0 };
}
