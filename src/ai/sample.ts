import {
  ADVERSARIAL_NOTICE,
  CLEAN_NOTICE,
  GOOD_PROPOSAL,
  INJECTED_PROPOSAL,
  OMITS_FEE_AND_EXEMPTION_PROPOSAL,
} from "@/fixtures/notices";
import type { AnalyseOutcome, InferenceProvider } from "./types";

/**
 * SAMPLE MODE. Replays stored fixture proposals for known sample notices.
 * It is never AI and is always labelled as such (origin: "sample").
 * The proposal still goes through the real parser and verifier.
 */
export const SAMPLES = [
  {
    id: "clean",
    title: "Sample 1 — registration notice with a fee and an exemption",
    notice: CLEAN_NOTICE,
    proposal: GOOD_PROPOSAL,
  },
  {
    id: "omitted",
    title: "Sample 2 — a flawed checklist that leaves out the fee and exemption",
    notice: CLEAN_NOTICE,
    proposal: OMITS_FEE_AND_EXEMPTION_PROPOSAL,
  },
  {
    id: "injected",
    title: "Sample 3 — a notice with a sentence aimed at the AI, and a checklist that followed it",
    notice: ADVERSARIAL_NOTICE,
    proposal: INJECTED_PROPOSAL,
  },
] as const;

let selected: (typeof SAMPLES)[number]["id"] = "clean";
export function selectSample(id: (typeof SAMPLES)[number]["id"]) {
  selected = id;
}

export const sampleProvider: InferenceProvider = {
  id: "sample",
  async analyse(): Promise<AnalyseOutcome> {
    const s = SAMPLES.find((x) => x.id === selected)!;
    return { rawText: JSON.stringify(s.proposal), origin: "sample", latencyMs: 0, detail: s.title };
  },
};
