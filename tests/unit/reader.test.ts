import { describe, expect, it } from "vitest";
import { SHORTCUTS, initialReader, readerReducer } from "@/app/_components/reader-state";

describe("read-aloud state", () => {
  it("start, next, prev, repeat, ended, toggle", () => {
    let s = initialReader(4); // summary + 3 steps
    s = readerReducer(s, { type: "start" });
    expect([s.index, s.playing, s.started]).toEqual([0, true, true]);
    s = readerReducer(s, { type: "next" });
    expect(s.index).toBe(1);
    const n = s.nonce;
    s = readerReducer(s, { type: "repeat" });
    expect([s.index, s.nonce]).toEqual([1, n + 1]); // same item, spoken again
    s = readerReducer(s, { type: "prev" });
    s = readerReducer(s, { type: "prev" });
    expect(s.index).toBe(0); // clamped
    s = readerReducer(s, { type: "ended" });
    expect([s.index, s.playing]).toEqual([1, true]); // continues
    s = readerReducer(s, { type: "toggle" });
    expect(s.playing).toBe(false);
    s = readerReducer(s, { type: "toggle" });
    expect([s.index, s.playing]).toEqual([1, true]); // resumes at the same step
    s = readerReducer(s, { type: "goto", index: 3 });
    s = readerReducer(s, { type: "ended" });
    expect([s.index, s.playing]).toEqual([3, false]); // stops after the last step
  });
  it("speed steps within bounds", () => {
    let s = initialReader(2);
    for (let i = 0; i < 9; i++) s = readerReducer(s, { type: "rate", delta: 1 });
    expect(s.rate).toBe(1.75);
    for (let i = 0; i < 9; i++) s = readerReducer(s, { type: "rate", delta: -1 });
    expect(s.rate).toBe(0.75);
  });
  it("shortcuts all use a modifier (no single-letter keys that screen-reader browse modes use)", () => {
    for (const sc of SHORTCUTS) expect(sc.key.startsWith("Alt+Shift+")).toBe(true);
    // Chrome reserves Alt+Shift+I (feedback), T (toolbar), B (bookmarks bar), A (alerts).
    expect(SHORTCUTS.map((s) => s.code)).not.toEqual(expect.arrayContaining(["KeyI", "KeyT", "KeyB", "KeyA"]));
    expect(new Set(SHORTCUTS.map((s) => s.code)).size).toBe(SHORTCUTS.length);
  });
});
