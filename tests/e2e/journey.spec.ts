import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { findForbiddenWording } from "../../src/domain/wording";

/** Open the app in explicit Stored-sample mode, so tests behave the same with or without Firebase configured. */
async function open(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("radio", { name: /^Stored sample/ }).check();
}

test.describe("notice → evidence-checked checklist (sample mode, production build)", () => {
  test("golden path with keyboard and screen-reader semantics", async ({ page }) => {
    await page.goto("/"); // pristine default page: its default mode depends on whether Firebase is configured
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/from information to independence/i);

    // Live AI is enabled only when the build has Firebase configured, and honestly unavailable otherwise.
    const live = page.getByRole("radio", { name: /^Live AI/ });
    if (await live.isEnabled()) {
      await expect(live).toBeChecked(); // configured build defaults to live
      await expect(page.getByText(/not available in this deployment/i)).toHaveCount(0);
    } else {
      await expect(page.getByText(/not available in this deployment/i)).toBeVisible();
      await expect(page.getByRole("radio", { name: /^Stored sample/ })).toBeChecked();
    }
    await page.getByRole("radio", { name: /^Stored sample/ }).check();

    await page.getByRole("button", { name: /load sample notice/i }).click();
    await expect(page.getByLabel("Notice text")).toHaveValue(/RIVERBEND UNIVERSITY/);

    await page.getByRole("button", { name: "Analyse notice" }).click();
    const results = page.getByRole("heading", { name: /your checklist/i });
    await expect(results).toBeVisible();
    await expect(results).toBeFocused(); // focus moves to results

    await expect(page.getByRole("region", { name: "Overall result" })).toContainText(/a source was found for every step/i);
    // Origin is truthfully labelled as sample, never as AI.
    await expect(page.getByText("Sample mode (stored example, no AI used)")).toBeVisible();
    await expect(page.getByText(/not a live ai answer|stored example, not a live AI answer/i).first()).toBeVisible();

    const steps = page.locator("ol.steps > li");
    await expect(steps).toHaveCount(7);

    // Progress is tracked and announced
    await expect(page.getByText("0 of 7 steps confirmed by you")).toBeVisible();
    await page.getByRole("checkbox", { name: /Pay the registration fee at the bursary/ }).check();
    await expect(page.getByText("1 of 7 steps confirmed by you")).toBeVisible();
  });

  test("walkthrough: current step, previous/next, evidence fragment, keyboard only", async ({ page }) => {
    await open(page);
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
    await open(page);
    await page.getByLabel("Choose a sample").selectOption({ index: 1 });
    await page.getByRole("button", { name: /load sample notice/i }).click();
    await page.getByRole("button", { name: "Analyse notice" }).click();
    await expect(page.getByRole("region", { name: "Overall result" })).toContainText(/needs your review/i);
    const omitted = page.getByRole("region", { name: "Possibly missing steps" });
    await expect(omitted).toContainText("registration fee of ₦25,000");
    await expect(omitted).toContainText(/exempt/i);
  });

  test("invalid input shows a recoverable error and moves focus to it", async ({ page }) => {
    await open(page);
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
    await open(page);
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
      await open(page);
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

test.describe("trust tiers and wording (rendered page)", () => {
  async function renderedChromeText(page: import("@playwright/test").Page) {
    // Everything a user or screen reader gets, EXCEPT the user's own notice text and quoted evidence.
    return page.evaluate(() => {
      const clone = document.body.cloneNode(true) as HTMLElement;
      clone.querySelectorAll(".notice-view, blockquote.evidence, textarea, script, style, noscript, option").forEach((n) => n.remove());
      const labels = [...clone.querySelectorAll("[aria-label],[aria-description],[title],[alt]")].flatMap((n) =>
        ["aria-label", "aria-description", "title", "alt"].map((a) => n.getAttribute(a) ?? ""),
      );
      return [clone.textContent ?? "", ...labels].join(" | ");
    });
  }

  test("each step shows three separate tiers; 'source located' never claims correctness", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: /load sample notice/i }).click();
    await page.getByRole("button", { name: "Analyse notice" }).click();
    const feeStep = page.locator("ol.steps > li").nth(1);
    const tiers = feeStep.getByRole("list", { name: /trust checks for step 2/i });
    await expect(tiers).toContainText("Source located");
    await expect(tiers).toContainText("not that the step is right");
    await expect(tiers).toContainText("Machine check of values");
    await expect(tiers).toContainText("consistent with the quote");
    await expect(tiers).toContainText("Your confirmation");
    await expect(tiers).toContainText("Not confirmed yet");
    await feeStep.getByRole("checkbox").check();
    await expect(tiers).toContainText("Confirmed by you");
  });

  test("a step with no dates or amounts says there was nothing to check, not 'consistent'", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: /load sample notice/i }).click();
    await page.getByRole("button", { name: "Analyse notice" }).click();
    const receiptStep = page.locator("ol.steps > li").nth(2);
    await expect(receiptStep).toContainText("nothing to check");
  });

  for (const sample of [0, 1]) {
    test(`no forbidden wording anywhere in the rendered results (sample ${sample + 1}) incl. aria-labels`, async ({ page }) => {
      await open(page);
      await page.getByLabel("Choose a sample").selectOption({ index: sample });
      await page.getByRole("button", { name: /load sample notice/i }).click();
      await page.getByRole("button", { name: "Analyse notice" }).click();
      await expect(page.getByRole("heading", { name: /your checklist/i })).toBeVisible();
      await page.locator("details > summary").first().click();
      expect(findForbiddenWording(await renderedChromeText(page))).toEqual([]);
    });
  }

  test("no forbidden wording on the start page or the error state", async ({ page }) => {
    await open(page);
    expect(findForbiddenWording(await renderedChromeText(page))).toEqual([]);
    await page.getByLabel("Notice text").fill("too short");
    await page.getByRole("button", { name: "Analyse notice" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /could not be turned/i })).toBeVisible();
    expect(findForbiddenWording(await renderedChromeText(page))).toEqual([]);
  });
});

test.describe("sample mode makes no AI-service network calls", () => {
  test("sample mode never contacts Google or Firebase, whatever the build configuration", async ({ page }) => {
    const calls: string[] = [];
    page.on("request", (r) => {
      if (/googleapis.com|firebase/i.test(new URL(r.url()).hostname)) calls.push(r.url());
    });
    await open(page);
    await page.getByRole("button", { name: /load sample notice/i }).click();
    await page.getByRole("button", { name: "Analyse notice" }).click();
    await expect(page.getByRole("heading", { name: /your checklist/i })).toBeVisible();
    expect(calls).toEqual([]);
  });
});

test("sample 3: a step drawn from text aimed at the AI is refused and the warning is shown", async ({ page }) => {
  await open(page);
  await page.getByLabel("Choose a sample").selectOption({ index: 2 });
  await page.getByRole("button", { name: /load sample notice/i }).click();
  await page.getByRole("button", { name: "Analyse notice" }).click();
  await expect(page.getByRole("region", { name: /text addressed to an ai/i })).toContainText(/ignore all previous instructions/i);
  await expect(page.getByRole("region", { name: "Overall result" })).toContainText(/needs your review/i);
  const refused = page.getByRole("heading", { name: /not part of your checklist/i });
  await expect(refused).toBeVisible();
  await expect(page.getByText("You do not need to pay the registration fee").first()).toBeVisible();
  // the refused step is NOT in the ordered checklist
  await expect(page.locator("ol.steps > li")).toHaveCount(1);
});
