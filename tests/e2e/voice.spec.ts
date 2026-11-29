/**
 * Voice-lite: read aloud with Previous / Play-Pause / Next, Repeat, speed, per-step play and Alt+Shift shortcuts.
 * speechSynthesis is replaced by a recorder (no audio in CI); each utterance "ends" after a short delay.
 */
import { type Page, expect, test } from "@playwright/test";

async function fakeSpeech(page: Page) {
  await page.addInitScript(() => {
    const spoken: { text: string; rate: number }[] = [];
    (window as unknown as { __spoken: typeof spoken }).__spoken = spoken;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const voice = { name: "Test local voice", lang: "en-GB", localService: true, default: true, voiceURI: "test" };
    class Utterance {
      text: string;
      voice: unknown = null;
      lang = "";
      rate = 1;
      onend: ((e: Event) => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    Object.defineProperty(window, "SpeechSynthesisUtterance", { configurable: true, value: Utterance });
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        getVoices: () => [voice],
        cancel: () => {
          if (timer) clearTimeout(timer);
          timer = null;
        },
        speak: (u: SpeechSynthesisUtterance) => {
          spoken.push({ text: u.text, rate: u.rate });
          timer = setTimeout(() => u.onend?.(new Event("end") as SpeechSynthesisEvent), 400);
        },
        pause: () => {},
        resume: () => {},
      },
    });
  });
}

const spoken = (page: Page) => page.evaluate(() => (window as unknown as { __spoken: { text: string; rate: number }[] }).__spoken);
const status = (page: Page) => page.getByRole("group", { name: "Read aloud" }).getByRole("status");

test("read all aloud: summary then steps; previous, pause, next, repeat, speed; per-step play", async ({ page }) => {
  await fakeSpeech(page);
  await page.goto("/app?sample=clean");
  await expect(page.getByLabel("Notice text", { exact: true })).toHaveValue(/RIVERBEND/);
  await page.getByRole("button", { name: "Make my checklist" }).click();
  await page.getByRole("button", { name: "Read all aloud" }).click();
  await expect(status(page)).toHaveText(/Reading: (Summary|Step 1 of 7)/);
  expect((await spoken(page))[0].text).toMatch(/^7 steps · 7 found in your notice/);
  await expect(status(page)).toHaveText("Reading: Step 1 of 7", { timeout: 5000 }); // advanced on its own
  expect((await spoken(page))[1].text).toMatch(/^Step 1 of 7, /);
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(status(page)).toHaveText(/^Paused: /);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(status(page)).toHaveText(/^Reading: Step \d of 7/);
  await page.getByRole("button", { name: /^Faster/ }).click();
  await page.getByRole("button", { name: "Repeat" }).click();
  expect((await spoken(page)).at(-1)!.rate).toBe(1.25);
  await page.locator("ol.steps > li").nth(4).getByRole("button", { name: "Play this step: Step 5 of 7" }).click();
  await expect(status(page)).toHaveText("Reading: Step 5 of 7");
  expect((await spoken(page)).at(-1)!.text).toMatch(/^Step 5 of 7, /);
});

test("Alt+Shift shortcuts drive the reader; plain letters do nothing (left to screen readers)", async ({ page }) => {
  await fakeSpeech(page);
  await page.goto("/app?sample=clean");
  await expect(page.getByLabel("Notice text", { exact: true })).toHaveValue(/RIVERBEND/);
  await page.getByRole("button", { name: "Make my checklist" }).click();
  await expect(page.getByRole("heading", { name: "Your checklist" })).toBeFocused();
  await page.keyboard.press("k");
  expect(await spoken(page)).toHaveLength(0);
  await page.keyboard.press("Alt+Shift+KeyK");
  await expect(status(page)).toHaveText(/^Reading: /);
  await page.keyboard.press("Alt+Shift+KeyK");
  await expect(status(page)).toHaveText(/^Paused: /);
  await page.keyboard.press("Alt+Shift+KeyL");
  await expect(status(page)).toHaveText(/^Reading: Step/);
});

test("Help lists the keyboard shortcuts", async ({ page }) => {
  await page.goto("/how-we-check");
  await page.getByText("Keyboard shortcuts").click();
  await expect(page.getByText("Alt+Shift+K")).toBeVisible();
  await expect(page.getByText("Play or pause")).toBeVisible();
});
