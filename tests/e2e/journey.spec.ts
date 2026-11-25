import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("notice → evidence-checked checklist (sample mode, production build)", () => {
  test("golden path with keyboard and screen-reader semantics", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/from information to independence/i);

    // Live AI must be honestly unavailable when Firebase is not configured.
    const live = page.getByRole("radio", { name: /^Live AI/ });
    await expect(live).toBeDisabled();
    await expect(page.getByText(/not available in this deployment/i)).toBeVisible();
    await expect(page.getByRole("radio", { name: /^Stored sample/ })).toBeChecked();

    await page.getByRole("button", { name: /load sample notice/i }).click();
    await expect(page.getByLabel("Notice text")).toHaveValue(/RIVERBEND UNIVERSITY/);

    await page.getByRole("button", { name: "Analyse notice" }).click();
    const results = page.getByRole("heading", { name: /your checklist/i });
    await expect(results).toBeVisible();
    await expect(results).toBeFocused(); // focus moves to results

    await expect(page.getByRole("region", { name: "Overall result" })).toContainText(/every step matched your notice/i);
    // Origin is truthfully labelled as sample, never as AI.
    await expect(page.getByText("Sample mode (stored example, no AI used)")).toBeVisible();
    await expect(page.getByText(/not a live ai answer|stored example, not a live AI answer/i).first()).toBeVisible();

    const steps = page.getByRole("list", { name: /all steps, in order/i }).getByRole("listitem");
    await expect(steps).toHaveCount(7);

    // Progress is tracked and announced
    await expect(page.getByText("0 of 7 steps confirmed by you")).toBeVisible();
    await page.getByRole("checkbox", { name: /Pay the registration fee at the bursary/ }).check();
    await expect(page.getByText("1 of 7 steps confirmed by you")).toBeVisible();
  });

  test("walkthrough: current step, previous/next, evidence fragment, keyboard only", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /load sample notice/i }).click();
    await page.getByRole("button", { name: "Analyse notice" }).click();
    const current = page.getByTestId("walk-current");
    await expect(current).toContainText("Step 1 of 7");
    await expect(current).toContainText("Evidence from your notice");
    await expect(current).toContainText("Students with outstanding results must visit the Examinations Office");

    const next = page.getByRole("button", { name: "Next step" });
    await next.focus();
    await page.keyboard.press("Enter");
    await expect(current).toContainText("Step 2 of 7");
    await expect(current).toContainText("₦25,000");
    await expect(page.locator("mark")).toContainText("registration fee of ₦25,000");
    await page.getByRole("button", { name: "Previous step" }).focus();
    await page.keyboard.press("Space");
    await expect(current).toContainText("Step 1 of 7");
    await expect(page.getByRole("button", { name: "Previous step" })).toBeDisabled();
  });

  test("flawed checklist is flagged, not accepted (fail-closed negative demo)", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Choose a sample").selectOption({ index: 1 });
    await page.getByRole("button", { name: /load sample notice/i }).click();
    await page.getByRole("button", { name: "Analyse notice" }).click();
    await expect(page.getByRole("region", { name: "Overall result" })).toContainText(/needs your review/i);
    const omitted = page.getByRole("region", { name: "Possibly missing steps" });
    await expect(omitted).toContainText("registration fee of ₦25,000");
    await expect(omitted).toContainText(/exempt/i);
  });

  test("invalid input shows a recoverable error and moves focus to it", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Notice text").fill("too short");
    await page.getByRole("button", { name: "Analyse notice" }).click();
    const alert = page.getByRole("alert").filter({ hasText: /could not be turned/i });
    await expect(alert).toContainText(/too short/i);
    await expect(alert).toBeFocused();
    await expect(page.getByRole("heading", { name: /your checklist/i })).toHaveCount(0);
  });

  test("display settings change text size and contrast", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Text size").selectOption("xlarge");
    await expect(page.locator("html")).toHaveAttribute("data-text-size", "xlarge");
    await page.getByLabel(/high contrast/i).check();
    await expect(page.locator("html")).toHaveAttribute("data-contrast", "high");
  });

  test("skip link is the first tab stop and works", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: /skip to main content/i })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main")).toBeFocused();
  });

  test("no horizontal scrolling at the viewport width", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /load sample notice/i }).click();
    await page.getByRole("button", { name: "Analyse notice" }).click();
    await expect(page.getByRole("heading", { name: /your checklist/i })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});

test.describe("automated accessibility checks (axe) — supplement, not proof of WCAG conformance", () => {
  for (const contrast of ["normal", "high"] as const) {
    test(`results page has no axe violations (${contrast} contrast)`, async ({ page }) => {
      await page.goto("/");
      if (contrast === "high") await page.getByLabel(/high contrast/i).check();
      await page.getByRole("button", { name: /load sample notice/i }).click();
      await page.getByRole("button", { name: "Analyse notice" }).click();
      await expect(page.getByRole("heading", { name: /your checklist/i })).toBeVisible();
      await page.locator("details > summary").first().click();
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    });
  }
  test("initial page has no axe violations", async ({ page }) => {
    await page.goto("/");
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});
