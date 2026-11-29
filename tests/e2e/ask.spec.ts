/**
 * "Ask about this notice": on this device first; an answer is shown only with a sentence that is really in the notice.
 * Test double for Chrome's model (tests/e2e/support/fakes.ts); cloud endpoints are blocked and counted.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { NOTICE, fakeDeviceModel } from "./support/fakes";

test("ask on this device: a supported answer with its sentence; an unmatched answer is never shown", async ({ page }) => {
  await fakeDeviceModel(page);
  const cloud: string[] = [];
  await page.route(/generativelanguage\.googleapis\.com|firebasevertexai\.googleapis\.com/, (r) => {
    cloud.push(r.request().url());
    return r.abort();
  });
  await page.goto("/app");
  test.skip(!(await page.getByRole("group", { name: "Run on" }).count()), "Live AI is not configured in this build");
  await page.getByLabel("Notice text", { exact: true }).fill(NOTICE);
  await page.getByRole("button", { name: "Make my checklist" }).click();
  await expect(page.getByRole("button", { name: "Read all aloud" })).toBeVisible({ timeout: 30_000 });

  const box = page.getByRole("region", { name: "Ask about this notice" });
  await box.getByLabel("Your question").fill("How much is the fee?");
  await box.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(box.getByText("The registration fee is ₦25,000, paid at the bursary.")).toBeVisible();
  await expect(box.getByText("Answered on this device")).toBeVisible();
  await expect(box.getByText("Found in your notice")).toBeVisible();
  await expect(box.locator("blockquote")).toContainText("registration fee of ₦25,000");

  await box.getByLabel("Your question").fill("Is parking free?");
  await box.getByLabel("Your question").press("Enter");
  await expect(box.getByText("The notice doesn't say.")).toBeVisible();
  await expect(box.getByText("Parking is free for students.")).toHaveCount(0);
  await expect(box.getByText(/couldn't be found in your notice/)).toBeVisible();

  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);
  expect(cloud).toHaveLength(0);
});
