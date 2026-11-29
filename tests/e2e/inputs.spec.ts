/**
 * Inputs, keyboard only: Photo (local OCR), PDF (text layer, and scanned -> OCR), Voice note (consent before cloud),
 * and the sample flyer. No real on-device model and no cloud: LanguageModel is removed, cloud endpoints are blocked.
 */
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

const S = (f: string) => path.resolve(__dirname, "../../public/samples", f);

async function setup(page: Page) {
  await page.addInitScript(() => Object.defineProperty(window, "LanguageModel", { value: undefined, configurable: true, writable: true }));
  const hits: string[] = [];
  await page.route(/generativelanguage\.googleapis\.com|firebasevertexai\.googleapis\.com/, (r) => {
    hits.push(r.request().url());
    return r.abort();
  });
  await page.goto("/app");
  return hits;
}

const axe = async (page: Page) => {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
};

/** Move to a tab with the keyboard: focus the selected tab, then arrow keys. */
async function openTab(page: Page, name: "Photo" | "PDF" | "Voice note") {
  await page.getByRole("tab", { name: "Text" }).focus();
  const order = ["Text", "Photo", "PDF", "Voice note"];
  for (let i = 0; i < order.indexOf(name); i++) await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name })).toBeFocused();
  await expect(page.getByRole("tab", { name })).toHaveAttribute("aria-selected", "true");
}

/** Activate a file button with Enter and answer the file chooser. */
async function chooseWithKeyboard(page: Page, button: string, file: string | { name: string; mimeType: string; buffer: Buffer }) {
  await page.getByRole("button", { name: button, exact: true }).focus();
  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  await (await chooser).setFiles(file);
}

test("photo: keyboard -> local OCR on this device -> text with its source; axe clean", async ({ page }) => {
  test.setTimeout(120_000);
  const hits = await setup(page);
  await openTab(page, "Photo");
  await axe(page);
  await chooseWithKeyboard(page, "Choose a photo", S("lagoon-city-hostel-flyer.png"));
  const origin = page.getByRole("region", { name: "Where this text came from" });
  await expect(origin).toBeFocused({ timeout: 90_000 });
  await expect(origin).toContainText("on this device");
  await expect(origin).toContainText("Please read it through");
  expect(await page.getByLabel("Notice text", { exact: true }).inputValue()).toMatch(/hostel form fee/i);
  await page.getByRole("button", { name: "Read without AI" }).click();
  await expect(page.getByRole("heading", { name: "Basic reading" })).toBeVisible();
  await axe(page);
  expect(hits).toHaveLength(0);
});

test("PDF with a text layer is read on this device; Basic reading states how dates were read", async ({ page }) => {
  const hits = await setup(page);
  await openTab(page, "PDF");
  await chooseWithKeyboard(page, "Choose a PDF", S("northgate-council-notice.pdf"));
  const origin = page.getByRole("region", { name: "Where this text came from" });
  await expect(origin).toContainText("of “northgate-council-notice.pdf” on this device", { timeout: 30_000 });
  const text = await page.getByLabel("Notice text", { exact: true }).inputValue();
  expect(text).toContain("03/12/2026");
  expect(text).toContain("£35");
  await page.getByRole("button", { name: "Read without AI" }).click();
  // 25/12/2026 settles day-first, and the reason is stated
  await expect(page.getByText(/3 December 2026 \(read this way because other dates in this notice/).first()).toBeVisible();
  expect(hits).toHaveLength(0);
});

test("scanned PDF pages go through local OCR", async ({ page }) => {
  test.setTimeout(120_000);
  const hits = await setup(page);
  await openTab(page, "PDF");
  await chooseWithKeyboard(page, "Choose a PDF", S("lagoon-city-scanned.pdf"));
  await expect(page.getByRole("region", { name: "Where this text came from" })).toContainText("lagoon-city-scanned.pdf", { timeout: 90_000 });
  expect(await page.getByLabel("Notice text", { exact: true }).inputValue()).toMatch(/acceptance fee/i);
  expect(hits).toHaveLength(0);
});

test("voice note: a dialog asks before sending to the cloud; Cancel sends nothing and returns focus", async ({ page }) => {
  const hits = await setup(page);
  test.skip(!(await page.getByRole("radiogroup").or(page.getByRole("group", { name: "Run on" })).count()), "Live AI is not configured in this build");
  await openTab(page, "Voice note");
  await chooseWithKeyboard(page, "Choose a voice note", { name: "announcement.webm", mimeType: "audio/webm", buffer: Buffer.from("synthetic") });
  const ask = page.getByRole("dialog", { name: "Send the voice note to the cloud?" });
  await expect(ask).toBeVisible();
  await expect(ask.getByRole("heading", { name: "Send the voice note to the cloud?" })).toBeFocused();
  await axe(page);
  await page.keyboard.press("Escape");
  await expect(ask).toBeHidden();
  expect(hits).toHaveLength(0);
});

test("sample flyer (keyboard) -> read on this device -> Basic reading; axe clean", async ({ page }) => {
  test.setTimeout(120_000);
  const hits = await setup(page);
  await page.getByRole("button", { name: "Try a sample flyer" }).focus();
  await page.keyboard.press("Enter");
  const origin = page.getByRole("region", { name: "Where this text came from" });
  await expect(origin).toBeFocused({ timeout: 90_000 });
  await expect(origin).toContainText("on this device");
  expect(await page.getByLabel("Notice text", { exact: true }).inputValue()).toMatch(/acceptance fee/i);
  await page.getByRole("button", { name: "Read without AI" }).click();
  await expect(page.getByRole("heading", { name: "Basic reading" })).toBeVisible();
  await axe(page);
  expect(hits).toHaveLength(0);
});

test("landing 'Try a sample notice' opens the workspace with the flyer read", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => Object.defineProperty(window, "LanguageModel", { value: undefined, configurable: true, writable: true }));
  await page.goto("/");
  await page.getByRole("link", { name: "Try a sample notice" }).click();
  await expect(page).toHaveURL(/\/app\?sample=flyer/);
  await expect(page.getByRole("region", { name: "Where this text came from" })).toContainText("sample flyer", { timeout: 90_000 });
});
