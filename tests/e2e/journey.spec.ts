import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";
import { findForbiddenWording } from "../../src/core/wording";

/** Sample notices run through the labelled sample provider: same behaviour with or without Firebase configured. */
async function sample(page: Page, id: "clean" | "omitted" | "injected" = "clean") {
  await page.goto(`/app?sample=${id}`);
  await expect(page.getByLabel("Notice text", { exact: true })).toHaveValue(/RIVERBEND UNIVERSITY/);
  await page.getByRole("button", { name: "Make my checklist" }).click();
  await expect(page.getByRole("heading", { name: "Your checklist" })).toBeVisible();
}

const axe = async (page: Page) => {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
};

test("landing explains the product and opens the workspace", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Notices you can hear, and trust.");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await page.getByRole("link", { name: "Open AccessBridge" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your notice");
  await axe(page);
});

test.describe("notice → evidence-checked checklist (sample, production build)", () => {
  test("golden path: focus moves to the result, summary first, sample honestly labelled", async ({ page }) => {
    await sample(page);
    const heading = page.getByRole("heading", { name: "Your checklist" });
    await expect(heading).toBeFocused();
    await expect(page.getByText("7 steps · 7 found in your notice")).toBeVisible();
    await expect(page.getByText("Sample, not a live AI answer").first()).toBeVisible();
    const steps = page.locator("ol.steps > li");
    await expect(steps).toHaveCount(7);
    await expect(steps.first().getByRole("heading")).toContainText("Step 1 of 7");
    await expect(steps.nth(1)).toContainText("Found in your notice");
    await expect(steps.nth(1)).toContainText("Fee ₦25,000");
    // Evidence on request, highlighted in the notice.
    await steps.nth(1).getByRole("button", { name: "Show where it says this" }).click();
    await expect(steps.nth(1).locator("blockquote")).toContainText("registration fee of ₦25,000");
    await expect(page.locator("mark")).toContainText("registration fee of ₦25,000");
    await steps.nth(1).getByRole("checkbox", { name: "I've done this" }).check();
    await expect(steps.nth(1)).toHaveAttribute("data-done", "true");
    // Technical details exist but are collapsed by default.
    await expect(page.locator("details", { hasText: "Technical details" })).not.toHaveAttribute("open", "");
  });

  test("flawed checklist is flagged: missing fee and exemption listed under 'Also in your notice'", async ({ page }) => {
    await sample(page, "omitted");
    const also = page.locator("details", { hasText: "Also in your notice" });
    await also.locator("summary").click();
    await expect(also).toContainText("registration fee of ₦25,000");
    await expect(also).toContainText(/exempt/i);
  });

  test("text aimed at the AI is ignored and the step drawn from it is not added", async ({ page }) => {
    await sample(page, "injected");
    await expect(page.getByRole("region", { name: "Ignored text" })).toBeVisible();
    const notAdded = page.locator("details", { hasText: "Not added" });
    await notAdded.locator("summary").click();
    await expect(notAdded).toContainText("You do not need to pay the registration fee");
    await expect(page.locator("ol.steps > li")).toHaveCount(1);
  });

  test("empty notice: the button stays usable and sends you to the box", async ({ page }) => {
    await page.goto("/app");
    await page.getByRole("button", { name: "Make my checklist" }).click();
    await expect(page.getByLabel("Notice text", { exact: true })).toBeFocused();
    await expect(page.locator("#notice-help")).toHaveText("Add your notice first");
  });

  test("invalid input: plain error, focus moves to it, the notice is kept", async ({ page }) => {
    await page.goto("/app?sample=clean");
    await page.getByLabel("Notice text", { exact: true }).fill("too short");
    await page.getByRole("button", { name: "Make my checklist" }).click();
    const h = page.getByRole("heading", { name: "We couldn't make your checklist" });
    await expect(h).toBeFocused();
    await expect(page.getByRole("region", { name: "We couldn't make your checklist" }).getByRole("alert")).toContainText(/too short/i);
    await expect(page.getByText("Your notice is still here.")).toBeVisible();
    await expect(page.getByLabel("Notice text", { exact: true })).toHaveValue("too short");
  });

  test("display menu changes text size, contrast and motion", async ({ page }) => {
    await page.goto("/app");
    await page.getByRole("button", { name: "Display" }).click();
    await page.getByLabel("Text size").selectOption("xlarge");
    await expect(page.locator("html")).toHaveAttribute("data-text-size", "xlarge");
    await page.getByLabel("High contrast").check();
    await expect(page.locator("html")).toHaveAttribute("data-contrast", "high");
    await page.getByLabel("Reduce motion").check();
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
  });

  test("skip link first; the notice box is reached within 3 Tab presses from it", async ({ page }) => {
    await page.goto("/app");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main")).toBeFocused();
    for (let i = 0; i < 3; i++) {
      if (await page.getByLabel("Notice text", { exact: true }).evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press("Tab");
    }
    await expect(page.getByLabel("Notice text", { exact: true })).toBeFocused();
  });
});

test.describe("automated accessibility checks (axe): a supplement, not proof of conformance", () => {
  for (const contrast of ["normal", "high"] as const)
    test(`results have no axe violations (${contrast} contrast)`, async ({ page }) => {
      await page.addInitScript((c) => localStorage.setItem("accessbridge.display.v1", JSON.stringify({ contrast: c })), contrast);
      await sample(page);
      for (const d of await page.locator("details > summary").all()) await d.click();
      await axe(page);
    });
  test("workspace has no axe violations", async ({ page }) => {
    await page.goto("/app");
    await axe(page);
  });
});

test.describe("wording (rendered page)", () => {
  async function chromeText(page: Page) {
    // Everything a user or screen reader gets, EXCEPT the user's own notice text and quoted evidence.
    return page.evaluate(() => {
      const clone = document.body.cloneNode(true) as HTMLElement;
      clone.querySelectorAll(".notice-view, blockquote, textarea, script, style, noscript, option").forEach((n) => n.remove());
      const labels = [...clone.querySelectorAll("[aria-label],[title],[alt]")].flatMap((n) => ["aria-label", "title", "alt"].map((a) => n.getAttribute(a) ?? ""));
      return [clone.textContent ?? "", ...labels].join(" | ");
    });
  }
  for (const id of ["clean", "omitted", "injected"] as const)
    test(`no forbidden wording in the results (${id}), including collapsed sections`, async ({ page }) => {
      await sample(page, id);
      for (const d of await page.locator("details > summary").all()) await d.click();
      expect(findForbiddenWording(await chromeText(page))).toEqual([]);
    });
  test("no forbidden wording on the landing, the workspace or the error state", async ({ page }) => {
    await page.goto("/");
    expect(findForbiddenWording(await chromeText(page))).toEqual([]);
    await page.goto("/app");
    expect(findForbiddenWording(await chromeText(page))).toEqual([]);
    await page.getByLabel("Notice text", { exact: true }).fill("too short");
    await page.getByRole("button", { name: "Make my checklist" }).click();
    await expect(page.getByRole("region", { name: "We couldn't make your checklist" }).getByRole("alert")).toBeVisible();
    expect(findForbiddenWording(await chromeText(page))).toEqual([]);
  });
});

test("sample notices never contact Google or Firebase", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (r) => {
    if (/googleapis\.com|firebase/i.test(new URL(r.url()).hostname)) calls.push(r.url());
  });
  await sample(page);
  expect(calls).toEqual([]);
});
