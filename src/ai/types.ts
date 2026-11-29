import type { Origin } from "@/core/origin";

/** Where the answer actually came from. Reported from the runtime result, never from user preference. */
export type InferenceOrigin = Origin;

export type InferencePreference = "prefer_on_device" | "cloud_only";

export interface AnalyseOutcome {
  rawText: string;
  origin: InferenceOrigin;
  latencyMs: number;
  /** Free-text, e.g. the model id when the SDK exposes it. */
  detail?: string;
}

export interface AnalyseOptions {
  signal: AbortSignal;
  preference: InferencePreference;
  /** Set when the notice is processed in parts (chunked on-device extraction). */
  part?: { index: number; total: number };
  /** Progress callback: chunks (or sentences) done / total. */
  onChunk?: (done: number, total: number) => void;
  /** Sentence mode: the verified steps so far, after each sentence (progressive results). */
  onPartial?: (partial: import("@/workflow/analyse").AnalysisOk) => void;
  /** Sentence mode watchdog override (tests). */
  sentenceTimeoutMs?: number;
  /** Sentences per prompt in sentence mode (1 = one sentence per prompt). */
  batchSize?: number;
}

export interface InferenceProvider {
  readonly id: "firebase-hybrid" | "sample";
  analyse(notice: string, options: AnalyseOptions): Promise<AnalyseOutcome>;
  /** Sentence mode: one candidate sentence per single-turn prompt; rawText is a small JSON answer. */
  analyseSentence?(sentence: string, title: string, options: AnalyseOptions): Promise<AnalyseOutcome>;
  /** Batching experiment: several numbered sentences in one prompt; rawText is {results:[...]}. */
  analyseBatch?(sentences: string[], title: string, options: AnalyseOptions): Promise<AnalyseOutcome>;
  /** "Ask about this notice": one question, answered from the notice; rawText is {answer, quote}. */
  ask?(notice: string, question: string, options: AnalyseOptions): Promise<AnalyseOutcome>;
  /** Drop the on-device session so the next prompt starts a fresh one (watchdog). */
  reset?(): void;
}

export type InferenceErrorCode =
  | "NOT_CONFIGURED"
  | "APP_CHECK_MISSING"
  | "APP_CHECK_REJECTED"
  | "OFFLINE"
  | "NETWORK"
  | "TIMEOUT"
  | "CANCELLED"
  | "QUOTA"
  | "DEVICE_UNAVAILABLE"
  | "PROVIDER_ERROR";

export class InferenceError extends Error {
  constructor(
    public readonly code: InferenceErrorCode,
    /** Safe, plain-language message for the user. */
    public readonly userMessage: string,
    options?: { cause?: unknown; diagnostic?: string },
  ) {
    super(userMessage, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "InferenceError";
    this.diagnostic = options?.diagnostic;
  }

  /** Redacted technical detail (SDK error name/code/status). For developers and evidence, never raw provider text. */
  readonly diagnostic?: string;
}

/** Honest, user-facing wording for each origin. */
export function describeOrigin(
  origin: InferenceOrigin | "mixed",
  counts?: { on_device: number; in_cloud: number },
): { label: string; privacy: string } {
  switch (origin) {
    case "mixed":
      return {
        label: `Mixed: ${counts?.on_device ?? 0} step(s) on this device, ${counts?.in_cloud ?? 0} step(s) in the cloud`,
        privacy: "Part of your notice was processed on this device; the parts re-checked in the cloud were sent to Google's cloud AI service.",
      };
    case "on_device":
      return {
        label: "On this device (Chrome's built-in model)",
        privacy: "Your notice was processed on this device and was not sent to Google's servers for this analysis.",
      };
    case "in_cloud":
      return {
        label: "In the cloud (Google Gemini through Firebase AI Logic)",
        privacy: "Your notice text was sent to Google's cloud AI service to produce this analysis.",
      };
    case "sample":
      return {
        label: "Sample mode (stored example, no AI used)",
        privacy: "Nothing was sent anywhere. This is a stored example, not a live AI answer.",
      };
  }
}
