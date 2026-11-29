/**
 * Phase 2 inputs, keyboard only: Image (local OCR), PDF (text layer, and scanned -> OCR), Voice (consent before cloud).
 * No real on-device model and no cloud: LanguageModel is removed and cloud endpoints are blocked and counted.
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
  await page.goto("/");
  return hits;
}

const axe = async (page: Page) => {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
};

/** Move to a tab with the keyboard: focus the selected tab, then arrow keys. */
async function openTab(page: Page, name: "Image" | "PDF" | "Voice") {
  await page.getByRole("tab", { name: "Text" }).focus();
  const order = ["Text", "Image", "PDF", "Voice"];
  for (let i = 0; i < order.indexOf(name); i++) await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name })).toBeFocused();
  await expect(page.getByRole("tab", { name })).toHaveAttribute("aria-selected", "true");
}

/** Activate a file button with Enter and answer the file chooser. */
async function chooseWithKeyboard(page: Page, button: string, file: string | { name: string; mimeType: string; buffer: Buffer }) {
  await page.getByRole("button", { name: button }).focus();
  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  await (await chooser).setFiles(file);
}

test("image: keyboard -> local OCR on this device -> text with its origin; axe clean", async ({ page }) => {
  test.setTimeout(120_000);
  const hits = await setup(page);
  await openTab(page, "Image");
  await axe(page);
  await chooseWithKeyboard(page, "Choose an image", S("lagoon-city-hostel-flyer.png"));
  const origin = page.getByRole("region", { name: "Where this text came from" });
  await expect(origin).toBeFocused({ timeout: 90_000 });
  await expect(origin).toContainText("on this device by local text recognition");
  await expect(origin).toContainText("not checked by code");
  expect(await page.getByLabel("Notice text", { exact: true }).inputValue()).toMatch(/hostel form fee/i);
  await page.getByRole("button", { name: "Basic mode (no AI)" }).click();
  await expect(page.getByRole("heading", { name: "Basic mode: text read and key facts found by code, no AI steps." })).toBeVisible();
  await axe(page);
  expect(hits).toHaveLength(0);
});

test("PDF with a text layer is read on this device", async ({ page }) => {
  const hits = await setup(page);
  await openTab(page, "PDF");
  await chooseWithKeyboard(page, "Choose a PDF", S("northgate-council-notice.pdf"));
  const origin = page.getByRole("region", { name: "Where this text came from" });
  await expect(origin).toContainText("Text read from the PDF “northgate-council-notice.pdf” on this device", { timeout: 30_000 });
  const text = await page.getByLabel("Notice text", { exact: true }).inputValue();
  expect(text).toContain("03/12/2026");
  expect(text).toContain("£35");
  await page.getByRole("button", { name: "Basic mode (no AI)" }).click();
  // 25/12/2026 settles day-first, and the reason is stated
  await expect(page.getByText(/Numeric dates are read day first because other dates in this notice/)).toBeVisible();
  await expect(page.getByText("(3 December 2026", { exact: false }).first()).toBeVisible();
  expect(hits).toHaveLength(0);
});

test("scanned PDF pages go through local OCR", async ({ page }) => {
  test.setTimeout(120_000);
  const hits = await setup(page);
  await openTab(page, "PDF");
  await chooseWithKeyboard(page, "Choose a PDF", S("lagoon-city-scanned.pdf"));
  await expect(page.getByRole("region", { name: "Where this text came from" })).toContainText("scanned page(s) were read by local text recognition", { timeout: 90_000 });
  expect(await page.getByLabel("Notice text", { exact: true }).inputValue()).toMatch(/acceptance fee/i);
  expect(hits).toHaveLength(0);
});

test("voice note: asks before sending to the cloud; Cancel sends nothing", async ({ page }) => {
  const hits = await setup(page);
  const live = page.getByRole("radio", { name: /^Live AI/ });
  test.skip(await live.isDisabled(), "Live AI is not configured in this build");
  await live.check();
  await openTab(page, "Voice");
  await chooseWithKeyboard(page, "Upload a voice note", { name: "announcement.webm", mimeType: "audio/webm", buffer: Buffer.from("synthetic") });
  const ask = page.getByRole("region", { name: "Send the voice note to the cloud?" });
  await expect(ask).toBeFocused();
  await expect(ask).toContainText("Voice notes can only be transcribed in the cloud.");
  await axe(page);
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(ask).toBeHidden();
  expect(hits).toHaveLength(0);
});

test("judge story: 'Try a sample WhatsApp flyer' (keyboard) -> flyer read on this device -> facts; platform matrix is honest; axe clean", async ({ page }) => {
  test.setTimeout(120_000);
  const hits = await setup(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("From information to independence");
  await expect(page.getByRole("list", { name: "How it works" }).getByRole("listitem")).toHaveCount(3);
  const matrix = page.getByRole("region", { name: "Where it runs" }).or(page.locator("section", { has: page.getByRole("heading", { name: "Where it runs" }) }));
  await expect(matrix.getByRole("listitem").filter({ hasText: "Android app" })).toContainText("In development");
  await expect(matrix.getByRole("listitem").filter({ hasText: "Chrome on a computer" })).toContainText("Available now");
  await page.getByRole("button", { name: "Try a sample WhatsApp flyer" }).focus();
  await page.keyboard.press("Enter");
  const origin = page.getByRole("region", { name: "Where this text came from" });
  await expect(origin).toBeFocused({ timeout: 90_000 });
  await expect(origin).toContainText("on this device by local text recognition");
  expect(await page.getByLabel("Notice text", { exact: true }).inputValue()).toMatch(/acceptance fee/i);
  await page.getByRole("button", { name: "Basic mode (no AI)" }).click();
  await expect(page.getByRole("heading", { name: "Basic mode: text read and key facts found by code, no AI steps." })).toBeVisible();
  await axe(page);
  expect(hits).toHaveLength(0);
});
