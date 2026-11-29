/**
 * Routing, disclosure and offline behaviour (finding F2) with the REAL Firebase AI Logic SDK dispatch.
 * Only the browser's built-in model (window.LanguageModel) is replaced by a test double, so no real
 * on-device model is needed; every request to the cloud endpoint is blocked and counted.
 * Skipped when the build has no Firebase configuration (Live AI disabled), e.g. in CI.
 */
import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

const axe = async (page: Page) => {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
};

const NOTICE = `RIVERBEND UNIVERSITY — OFFICE OF THE REGISTRAR
Students must pay the registration fee of ₦25,000 at the bursary before they can register.
Every student must upload a scanned copy of the payment receipt to the portal.`;

async function fakeDeviceModel(page: Page) {
  await page.addInitScript(() => {
    const pay = "Students must pay the registration fee of ₦25,000 at the bursary before they can register.";
    const upload = "Every student must upload a scanned copy of the payment receipt to the portal.";
    const task = (id: string, order: number, action: string, quote: string, amounts: { text: string }[]) => ({
      id, order, action, kind: "action", mandatory: true, deadline: "not_applicable", dates: [], amounts, quote, explanation: "",
    });
    (window as unknown as { __prompts: number }).__prompts = 0;
    (window as unknown as { LanguageModel: unknown }).LanguageModel = {
      availability: async () => "available",
      params: async () => ({ defaultTopK: 3, maxTopK: 8, defaultTemperature: 1, maxTemperature: 2 }),
      create: async () => ({
        destroy() {},
        prompt: async (contents: unknown) => {
          (window as unknown as { __prompts: number }).__prompts++;
          const text = JSON.stringify(contents);
          // Sentence mode (the on-device default): one sentence per prompt, answered as {isStep, actions}.
          if (text.includes("<sentence>")) {
            const sentence = /<sentence>([\s\S]*?)<\/sentence>/.exec(text)?.[1] ?? "";
            if (sentence.includes("pay the registration fee"))
              return JSON.stringify({ isStep: true, actions: [{ action: "Pay the registration fee of ₦25,000 at the bursary", condition: "" }] });
            if (sentence.includes("upload a scanned copy"))
              return JSON.stringify({ isStep: true, actions: [{ action: "Upload a scanned copy of the payment receipt to the portal", condition: "" }] });
            return JSON.stringify({ isStep: false, actions: [] });
          }
          const tasks = [];
          if (text.includes("pay the registration fee")) tasks.push(task("t1", 1, "Pay the registration fee at the bursary", pay, [{ text: "₦25,000" }]));
          if (text.includes("upload a scanned copy")) tasks.push(task("t2", 2, "Upload a scanned copy of the payment receipt to the portal", upload, []));
          return JSON.stringify({ tasks, unknowns: [] });
        },
      }),
    };
  });
}

async function countCloud(page: Page) {
  const hits: string[] = [];
  await page.route(/generativelanguage\.googleapis\.com|firebasevertexai\.googleapis\.com/, (route) => {
    hits.push(route.request().url());
    return route.abort();
  });
  return hits;
}

async function openLive(page: Page) {
  await page.goto("/app");
  test.skip(!(await page.getByRole("group", { name: "Run on" }).count()), "Live AI is not configured in this build");
  await expect(page.locator("#device-status")).toContainText("Ready on this device");
  await page.getByLabel("Notice text", { exact: true }).fill(NOTICE);
}

const runOn = (page: Page, name: RegExp) => page.getByRole("radio", { name }).check();

test("offline + Automatic + ready device: runs on this device automatically and says so (F2)", async ({ page, context }) => {
  await fakeDeviceModel(page);
  const cloud = await countCloud(page);
  await openLive(page);
  await page.waitForLoadState("networkidle"); // SDK code preloaded
  await expect(page.locator("html[data-analysis-cached='1']")).toBeAttached({ timeout: 15_000 }); // analysis code fetched for offline use
  await context.setOffline(true);
  await expect(page.locator("#run-status")).toHaveText("Ready on this device. We'll ask before using the cloud.");
  await page.getByRole("button", { name: "Make my checklist" }).click();
  await expect(page.getByRole("heading", { name: "Your checklist" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Read all aloud" })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("ol.steps > li")).toHaveCount(2);
  await expect(page.locator("ol.steps").getByText("Made on this device").first()).toBeVisible();
  await axe(page);
  expect(cloud).toHaveLength(0);
});

test("offline + Cloud + ready device: a dialog offers this device instead of a dead end (F2), keyboard only", async ({ page, context }) => {
  await fakeDeviceModel(page);
  const cloud = await countCloud(page);
  await openLive(page);
  await runOn(page, /^Cloud/);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("html[data-analysis-cached='1']")).toBeAttached({ timeout: 15_000 });
  await context.setOffline(true);
  await page.getByRole("button", { name: "Make my checklist" }).focus();
  await page.keyboard.press("Enter");
  const offer = page.getByRole("dialog", { name: "Use this device instead?" });
  await expect(offer).toBeVisible();
  await expect(offer).toContainText("You're offline, but this device can make your checklist.");
  await expect(offer.getByRole("heading", { name: "Use this device instead?" })).toBeFocused();
  await axe(page);
  await page.keyboard.press("Tab");
  await expect(offer.getByRole("button", { name: "Make it on this device" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("ol.steps").getByText("Made on this device").first()).toBeVisible({ timeout: 20_000 });
  expect(cloud).toHaveLength(0);
});

async function noDeviceModel(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, "LanguageModel", { value: undefined, configurable: true, writable: true });
  });
}

async function failingDeviceModel(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { LanguageModel: unknown }).LanguageModel = {
      availability: async () => "available",
      params: async () => ({ defaultTopK: 3, maxTopK: 8, defaultTemperature: 1, maxTemperature: 2 }),
      create: async () => ({
        destroy() {},
        prompt: async () => {
          throw new DOMException("The model could not run", "QuotaExceededError");
        },
      }),
    };
  });
}

test("Automatic without a device model asks before sending; 'Keep it on this device' sends nothing", async ({ page }) => {
  await noDeviceModel(page);
  const cloud = await countCloud(page);
  await page.goto("/app");
  test.skip(!(await page.getByRole("group", { name: "Run on" }).count()), "Live AI is not configured in this build");
  await expect(page.locator("#run-status")).toHaveText("Not available on this device. We'll ask before using the cloud.");
  await page.getByLabel("Notice text", { exact: true }).fill(NOTICE);
  await page.getByRole("button", { name: "Make my checklist" }).click();
  const ask = page.getByRole("dialog", { name: "Send to the cloud?" });
  await expect(ask).toBeVisible();
  await expect(ask.getByRole("heading", { name: "Send to the cloud?" })).toBeFocused(); // nothing pre-selected
  await expect(ask).toContainText("This sends your notice to Google's cloud AI to make your checklist.");
  await expect(ask.getByRole("checkbox", { name: "Don't ask again this session" })).not.toBeChecked();
  await axe(page);
  await ask.getByRole("button", { name: "Keep it on this device" }).click();
  await expect(ask).toBeHidden();
  await expect(page.getByRole("heading", { name: "Basic reading" })).toBeVisible();
  expect(cloud).toHaveLength(0);
});

test("This device only, on a browser without the built-in model, is honestly blocked", async ({ page }) => {
  await noDeviceModel(page);
  const cloud = await countCloud(page);
  await page.goto("/app");
  test.skip(!(await page.getByRole("group", { name: "Run on" }).count()), "Live AI is not configured in this build");
  await runOn(page, /^This device only/);
  await page.getByLabel("Notice text", { exact: true }).fill(NOTICE);
  await page.getByRole("button", { name: "Make my checklist" }).click();
  await expect(page.getByRole("heading", { name: "We couldn't make your checklist" })).toBeFocused();
  await expect(page.getByRole("region", { name: "We couldn't make your checklist" }).getByRole("alert")).toContainText("Not supported on this device");
  expect(cloud).toHaveLength(0);
});

test("a device failure is labelled as a device failure (not cloud quota) and offers the cloud only with consent", async ({ page }) => {
  await failingDeviceModel(page);
  const cloud = await countCloud(page);
  await openLive(page);
  await page.getByRole("button", { name: "Make my checklist" }).click();
  await expect(page.getByRole("region", { name: "We couldn't make your checklist" }).getByRole("alert")).toContainText("This device could not complete the analysis with its on-device model. Nothing was sent to the cloud.");
  await expect(page.getByRole("region", { name: "We couldn't make your checklist" }).getByRole("alert")).not.toContainText(/quota/i);
  await expect(page.getByRole("dialog", { name: "Send to the cloud?" })).toBeVisible();
  expect(cloud).toHaveLength(0);
});
