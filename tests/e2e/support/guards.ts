/**
 * Design-law guards, run in the page. Each returns a list of violations (empty = pass).
 * Proven by tests/e2e/guards.spec.ts, which injects one violation of each kind and expects it to be caught.
 */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

/** Developer language that must not appear in the default view (closed disclosures are excluded). */
export const BANNED = /\b(firebase|gemini|nano|sdk|inference\w*|chunks?|span|policy|tiers?|schema|app check|recaptcha|inferenceSource|verify-\d)\b|\b\d[\d,]*\s?ms\b|\b[a-z]+_[a-z_]+\b|[①②③]/i;

/** Visible text outside closed <details> and outside the footer (which names the technology on purpose). */
export async function bannedWords(page: Page): Promise<string[]> {
  return page.evaluate((src) => {
    const re = new RegExp(src, "i");
    const hits: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || el.closest("footer, script, style, [aria-hidden='true']")) continue;
      const closed = el.closest("details:not([open])");
      if (closed && !el.closest("summary")) continue;
      if (!el.checkVisibility?.() && !el.closest(".sr-only")) continue;
      const t = n.textContent ?? "";
      const m = re.exec(t);
      if (m) hits.push(`${m[0]} in “${t.trim().slice(0, 80)}”`);
    }
    return hits;
  }, BANNED.source);
}

export async function sidewaysScroll(page: Page): Promise<string[]> {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  return r.sw > r.cw + 1 ? [`page is ${r.sw}px wide in a ${r.cw}px viewport`] : [];
}

/** Filled primary buttons in view (inside an open dialog, only the dialog counts). */
export async function primaryButtons(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const scope = document.querySelector("[role=dialog]") ?? document.body;
    const prim = [...scope.querySelectorAll<HTMLElement>(".btn:not(.btn-secondary):not(.btn-quiet)")].filter((b) => b.checkVisibility?.());
    return prim.length > 1 ? [`${prim.length} primary buttons: ${prim.map((b) => b.textContent?.trim()).join(" | ")}`] : [];
  });
}

/** Interactive targets under 48x48 CSS px. Inline links inside sentences are excused (WCAG 2.5.8 exception). */
export async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const sel = "a[href], button, select, textarea, summary, [role=tab], input:not([type=hidden])";
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (!el.checkVisibility?.() || el.closest("[hidden]")) continue;
      if (el.tagName === "A" && el.closest("p, li") && !el.classList.contains("btn")) continue;
      let target: HTMLElement = el;
      if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio" || el.type === "file")) {
        const label = el.closest("label") ?? (el.id ? document.querySelector<HTMLElement>(`label[for="${el.id}"]`) : null);
        if (!label) {
          if (el.type === "file") continue; // hidden native file inputs are driven by a visible button
          out.push(`${el.type} without a label`);
          continue;
        }
        target = label;
      }
      const r = target.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.width < 47.5 || r.height < 47.5) out.push(`${Math.round(r.width)}x${Math.round(r.height)} “${(target.textContent ?? target.getAttribute("aria-label") ?? "").trim().slice(0, 40)}”`);
    }
    return out;
  });
}

/** Under reduced motion, no element may animate or transition for longer than 0 ms. */
export async function motionUnderReduced(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const ms = (v: string) => Math.max(...v.split(",").map((s) => (s.trim().endsWith("ms") ? parseFloat(s) : parseFloat(s) * 1000)));
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      const cs = getComputedStyle(el);
      const t = ms(cs.transitionDuration);
      const a = cs.animationName !== "none" ? ms(cs.animationDuration) : 0;
      if (t > 0 || a > 0) out.push(`${el.tagName.toLowerCase()}.${el.className}: transition ${t}ms, animation ${a}ms`);
    }
    return out.slice(0, 10);
  });
}

export async function axeSerious(page: Page): Promise<string[]> {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
}

export async function allGuards(page: Page) {
  return {
    banned: await bannedWords(page),
    sideways: await sidewaysScroll(page),
    primary: await primaryButtons(page),
    targets: await smallTargets(page),
    axe: await axeSerious(page),
  };
}
