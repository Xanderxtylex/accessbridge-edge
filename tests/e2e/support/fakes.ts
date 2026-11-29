/**
 * Test doubles shared by e2e and UI-audit specs. Nothing here reaches Google:
 *  - fakeDeviceModel: replaces Chrome's window.LanguageModel (speaks the sentence and whole-plan protocols).
 *  - mockCloud: answers App Check and generateContent locally (status and delay configurable), and counts calls.
 *  - noDeviceModel: removes window.LanguageModel.
 */
import type { Page } from "@playwright/test";

export const NOTICE = `RIVERBEND UNIVERSITY — OFFICE OF THE REGISTRAR
Students must pay the registration fee of ₦25,000 at the bursary before they can register.
Every student must upload a scanned copy of the payment receipt to the portal.
Students are required to bring a printed copy of their course form to the department office by 03/12/2026.
For help, email registry@riverbend.example.`;

const PAY = "Students must pay the registration fee of ₦25,000 at the bursary before they can register.";
const UPLOAD = "Every student must upload a scanned copy of the payment receipt to the portal.";
const BRING = "Students are required to bring a printed copy of their course form to the department office by 03/12/2026.";

export async function noDeviceModel(page: Page) {
  await page.addInitScript(() => Object.defineProperty(window, "LanguageModel", { value: undefined, configurable: true, writable: true }));
}

/** delayMs: per prompt, so the loading state can be captured. */
export async function fakeDeviceModel(page: Page, delayMs = 0) {
  await page.addInitScript(
    ({ delayMs, PAY, UPLOAD }) => {
      const wait = () => new Promise((r) => setTimeout(r, delayMs));
      (window as unknown as { LanguageModel: unknown }).LanguageModel = {
        availability: async () => "available",
        params: async () => ({ defaultTopK: 3, maxTopK: 8, defaultTemperature: 1, maxTemperature: 2 }),
        create: async () => ({
          destroy() {},
          prompt: async (contents: unknown) => {
            await wait();
            const text = JSON.stringify(contents);
            if (text.includes("<question>")) {
              const q = /<question>([\s\S]*?)<\/question>/.exec(text)?.[1] ?? "";
              if (/fee/i.test(q)) return JSON.stringify({ answer: "The registration fee is ₦25,000, paid at the bursary.", quote: PAY });
              if (/parking/i.test(q)) return JSON.stringify({ answer: "Parking is free for students.", quote: "Parking is free for all students." });
              return JSON.stringify({ answer: "", quote: "" });
            }
            if (text.includes("<sentence>")) {
              const s = /<sentence>([\s\S]*?)<\/sentence>/.exec(text)?.[1] ?? "";
              if (s.includes("pay the registration fee")) return JSON.stringify({ isStep: true, actions: [{ action: "Pay the registration fee of ₦25,000 at the bursary", condition: "" }] });
              if (s.includes("upload a scanned copy")) return JSON.stringify({ isStep: true, actions: [{ action: "Upload a scanned copy of the payment receipt to the portal", condition: "" }] });
              // "bring" is left out on purpose, so the result shows a sentence not turned into a step.
              return JSON.stringify({ isStep: false, actions: [] });
            }
            const t = (id: string, order: number, action: string, quote: string, amounts: { text: string }[]) => ({
              id, order, action, kind: "action", mandatory: true, deadline: "not_applicable", dates: [], amounts, quote, explanation: "",
            });
            const tasks = [];
            if (text.includes("pay the registration fee")) tasks.push(t("t1", 1, "Pay the registration fee at the bursary", PAY, [{ text: "₦25,000" }]));
            if (text.includes("upload a scanned copy")) tasks.push(t("t2", 2, "Upload a scanned copy of the payment receipt to the portal", UPLOAD, []));
            return JSON.stringify({ tasks, unknowns: [] });
          },
        }),
      };
    },
    { delayMs, PAY, UPLOAD },
  );
}

/** A full cloud plan for NOTICE (includes the ambiguous date, so a step needs review). */
export const CLOUD_PLAN = {
  tasks: [
    { id: "t1", order: 1, action: "Pay the registration fee of ₦25,000 at the bursary", kind: "payment", mandatory: true, deadline: "not_applicable", dates: [], amounts: [{ text: "₦25,000" }], quote: PAY, explanation: "" },
    { id: "t2", order: 2, action: "Upload a scanned copy of the payment receipt to the portal", kind: "action", mandatory: true, deadline: "not_applicable", dates: [], amounts: [], quote: UPLOAD, explanation: "" },
    { id: "t3", order: 3, action: "Bring a printed copy of your course form to the department office", kind: "deadline", mandatory: true, deadline: "stated", dates: [{ text: "03/12/2026" }], amounts: [], quote: BRING, explanation: "" },
  ],
  unknowns: ["Which department office should the course form go to?"],
};

/** Local stand-in for App Check + Firebase AI Logic cloud calls. */
export async function mockCloud(page: Page, opts: { status?: number; body?: unknown; delayMs?: number } = {}) {
  const calls: string[] = [];
  await page.route(/content-firebaseappcheck\.googleapis\.com/, (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ token: "test-app-check-token", ttl: "3600s" }) }),
  );
  await page.route(/generativelanguage\.googleapis\.com|firebasevertexai\.googleapis\.com/, async (r) => {
    calls.push(r.request().url());
    if (opts.delayMs) await new Promise((res) => setTimeout(res, opts.delayMs));
    const status = opts.status ?? 200;
    if (status !== 200) return r.fulfill({ status, contentType: "application/json", body: JSON.stringify({ error: { code: status, message: "test error", status: "UNAVAILABLE" } }) });
    const text = JSON.stringify(opts.body ?? CLOUD_PLAN);
    return r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP", index: 0 }] }),
    });
  });
  return calls;
}
