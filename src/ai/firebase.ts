import { readConfig } from "./config";
import { buildUserPrompt, SYSTEM_INSTRUCTION } from "./prompt";
import {
  type AnalyseOptions,
  type AnalyseOutcome,
  InferenceError,
  type InferenceOrigin,
  type InferenceProvider,
} from "./types";
import { PROPOSAL_JSON_SCHEMA } from "@/core/json-schema";
import { ASK_JSON_SCHEMA, buildAskPrompt } from "@/core/ask-prompt";
import { BATCH_JSON_SCHEMA, buildBatchPrompt, buildSentencePrompt, SENTENCE_JSON_SCHEMA } from "@/core/sentence-prompt";

const REQUEST_TIMEOUT_MS = 60_000;
/** On-device inference is slower (measured 2026-11-28: one 2-part notice took > 60 s per part); allow more time. */
const DEVICE_TIMEOUT_MS = 180_000;
const timeoutFor = (m: SdkMode) => (m === "only_in_cloud" ? REQUEST_TIMEOUT_MS : DEVICE_TIMEOUT_MS);

type GenerativeModel = import("firebase/ai").GenerativeModel;
type AppCheckInstance = import("firebase/app-check").AppCheck;

/** The four SDK inference modes. The product UI offers two; the dev probe exercises all four. */
import type { SdkMode } from "@/core/router";
export type { SdkMode };

const MODE_KEY = {
  prefer_on_device: "PREFER_ON_DEVICE",
  only_on_device: "ONLY_ON_DEVICE",
  only_in_cloud: "ONLY_IN_CLOUD",
  prefer_in_cloud: "PREFER_IN_CLOUD",
} as const;

export const modeFromPreference = (p: AnalyseOptions["preference"]): SdkMode =>
  p === "cloud_only" ? "only_in_cloud" : "prefer_on_device";

const usesDevice = (m: SdkMode) => m !== "only_in_cloud";

const models = new Map<string, Promise<GenerativeModel>>();
let appCheck: AppCheckInstance | null = null;

function isLocalHost(): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(globalThis.location?.hostname ?? "");
}

/** Redacted, bounded description of an SDK error. Never includes keys or request URLs. */
export function diagnose(e: unknown): string {
  if (!(e instanceof Error)) return "non-Error thrown";
  const anyE = e as Error & { code?: string; status?: number; customErrorData?: { status?: number } };
  const status = anyE.status ?? anyE.customErrorData?.status;
  const msg = e.message
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[redacted-key]")
    .replace(/https?:\/\/\S+/g, "[url]")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "[redacted-id]")
    .slice(0, 220);
  return [e.name, anyE.code ? `code=${anyE.code}` : "", status ? `status=${status}` : "", msg].filter(Boolean).join(" | ");
}

/** Initialise Firebase, App Check and the hybrid model lazily, in the browser only. */
export type ModelKind = "plan" | "sentence" | "batch" | "ask" | "transcribe";

const TRANSCRIBE_INSTRUCTION =
  "Transcribe ALL text in the attached image or audio exactly as written or spoken, in reading order. Keep dates, amounts, " +
  "names, links and numbers exactly as they appear. Output only the transcription, with line breaks between lines. " +
  "Do not summarise, translate, correct or add anything. If there is no text or speech, output nothing.";

async function getModel(mode: SdkMode, kind: ModelKind = "plan", modelName?: string): Promise<GenerativeModel> {
  if (typeof window === "undefined") {
    throw new InferenceError("PROVIDER_ERROR", "AI analysis runs in your browser, not on the server.");
  }
  const cloudModel = modelName ?? readConfig().cloudModel;
  const cacheKey = `${kind}:${mode}:${cloudModel}`;
  const cached = models.get(cacheKey);
  if (cached) return cached;

  const cfg = readConfig();
  if (!cfg.firebase) {
    throw new InferenceError(
      "NOT_CONFIGURED",
      "The AI service is not configured in this deployment, so live analysis is unavailable. You can still try the labelled sample.",
    );
  }
  if (cfg.appCheck.kind === "none") {
    throw new InferenceError(
      "APP_CHECK_MISSING",
      "App Check is not configured for this deployment, so the AI service cannot be called safely. No notice text was sent.",
    );
  }

  const created = (async () => {
    const [{ getApps, initializeApp }, appCheckSdk, ai] = await Promise.all([
      import("firebase/app"),
      import("firebase/app-check"),
      import("firebase/ai"),
    ]);
    const app = getApps()[0] ?? initializeApp(cfg.firebase!);

    if (process.env.NODE_ENV !== "production" && cfg.appCheck.kind === "debug" && isLocalHost()) {
      // Debug provider: the SDK prints a token in the console to register under App Check > Manage debug tokens.
      (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    if (!(globalThis as { __abAppCheck?: boolean }).__abAppCheck) {
      appCheck = appCheckSdk.initializeAppCheck(app, {
        provider: new appCheckSdk.ReCaptchaEnterpriseProvider(
          cfg.appCheck.kind === "recaptcha-enterprise" ? cfg.appCheck.siteKey : "debug-placeholder-unused",
        ),
        isTokenAutoRefreshEnabled: true,
      });
      (globalThis as { __abAppCheck?: boolean }).__abAppCheck = true;
    }

    const aiInstance = ai.getAI(app, { backend: new ai.GoogleAIBackend() });
    if (kind === "transcribe")
      return ai.getGenerativeModel(aiInstance, {
        mode: ai.InferenceMode[MODE_KEY[mode]],
        onDeviceParams: {
          // Firebase docs: on-device image input is JPEG/PNG only; audio and PDF are not supported on-device.
          createOptions: {
            expectedInputs: [{ type: "text", languages: ["en"] }, { type: "image" }],
            expectedOutputs: [{ type: "text", languages: ["en"] }],
          },
        },
        inCloudParams: { model: cloudModel, systemInstruction: TRANSCRIBE_INSTRUCTION, generationConfig: { temperature: 0 } },
      });
    const schema = kind === "sentence" ? SENTENCE_JSON_SCHEMA : kind === "batch" ? BATCH_JSON_SCHEMA : kind === "ask" ? ASK_JSON_SCHEMA : PROPOSAL_JSON_SCHEMA;
    return ai.getGenerativeModel(aiInstance, {
      mode: ai.InferenceMode[MODE_KEY[mode]],
      onDeviceParams: {
        createOptions: {
          expectedInputs: [{ type: "text", languages: ["en"] }],
          expectedOutputs: [{ type: "text", languages: ["en"] }],
        },
        promptOptions: { responseConstraint: schema },
      },
      inCloudParams: {
        model: cloudModel,
        ...(kind === "plan" ? { systemInstruction: SYSTEM_INSTRUCTION } : {}),
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          responseJsonSchema: schema as unknown as Record<string, unknown>,
        },
      },
    });
  })();
  models.set(cacheKey, created);
  try {
    return await created;
  } catch (e) {
    models.delete(cacheKey);
    throw mapError(e);
  }
}

/**
 * Initialise Chrome's on-device model (downloading it first if needed).
 * MUST be called from a user gesture (click or key press). The SDK falls back to the cloud for
 * PREFER_ON_DEVICE requests made before the device model is ready, so call this before analysing.
 */
export async function prepareDeviceModel(
  onProgress: (fraction: number) => void,
  mode: SdkMode = "prefer_on_device",
  kind: ModelKind = "plan",
): Promise<void> {
  if (!usesDevice(mode)) return;
  const model = await getModel(mode, kind);
  try {
    await model.initializeDeviceModel(onProgress);
  } catch (e) {
    throw new InferenceError(
      "DEVICE_UNAVAILABLE",
      "The on-device model could not be prepared on this computer. Nothing was sent to the cloud.",
      { cause: e, diagnostic: diagnose(e) },
    );
  }
}

/**
 * DEV PROBE ONLY. Initialises App Check and requests a token so that, with the debug provider on localhost,
 * the SDK prints the debug token for the OWNER to register. Never call this from product code.
 */
export async function primeAppCheck(): Promise<{ ok: boolean; diagnostic?: string }> {
  if (process.env.NODE_ENV === "production") return { ok: false, diagnostic: "disabled in production builds" };
  await getModel("only_in_cloud");
  try {
    const { getToken } = await import("firebase/app-check");
    if (!appCheck) return { ok: false, diagnostic: "App Check not initialised" };
    await getToken(appCheck, false);
    return { ok: true };
  } catch (e) {
    return { ok: false, diagnostic: diagnose(e) };
  }
}

function mapError(e: unknown): InferenceError {
  if (e instanceof InferenceError) return e;
  const diagnostic = diagnose(e);
  const msg = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  if (typeof navigator !== "undefined" && navigator.onLine === false)
    return new InferenceError("OFFLINE", "You appear to be offline. Cloud analysis needs a connection; nothing was sent.", { cause: e, diagnostic });
  if (/failed to fetch|networkerror|network error|err_internet|err_network|load failed/i.test(msg))
    return new InferenceError("NETWORK", "The connection to the AI service failed. Nothing was analysed.", { cause: e, diagnostic });
  if (/abort/i.test(msg)) return new InferenceError("CANCELLED", "The analysis was cancelled.", { cause: e, diagnostic });
  if (/app.?check|appcheck|attestation|recaptcha/i.test(msg))
    return new InferenceError("APP_CHECK_REJECTED", "The AI service rejected this app's App Check token, so no analysis was produced.", { cause: e, diagnostic });
  if (/\b429\b|quota|rate[ _-]?limit|resource.?exhausted|too many requests/i.test(msg))
    return new InferenceError("QUOTA", "The AI service is busy or its free quota is used up. Try again later.", { cause: e, diagnostic });
  return new InferenceError("PROVIDER_ERROR", "The AI service could not complete the analysis. No checklist was produced.", { cause: e, diagnostic });
}

function abortable<T>(p: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new InferenceError("CANCELLED", "The analysis was cancelled."));
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    p.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

/** One single-turn prompt; origin from the SDK's inferenceSource, never assumed. */
async function runOnce(mode: SdkMode, kind: ModelKind, prompt: string, signal: AbortSignal, modelName?: string): Promise<AnalyseOutcome> {
  // Installed SDK (13.4.0, callCloudOrDevice): with NO LanguageModel global there is no Chrome adapter and the
  // request goes to the CLOUD even in ONLY_ON_DEVICE mode. Refuse instead, so a device-only request never leaves.
  if (mode === "only_on_device" && typeof (globalThis as { LanguageModel?: unknown }).LanguageModel === "undefined")
    throw new InferenceError("DEVICE_UNAVAILABLE", "This browser cannot run the on-device model. Nothing was sent.");
  const model = await getModel(mode, kind, modelName);
  const started = performance.now();
  const timeoutSignal = AbortSignal.timeout(timeoutFor(mode));
  try {
    const result = await abortable(model.generateContent(prompt, { timeout: timeoutFor(mode) }), AbortSignal.any([signal, timeoutSignal]));
    const source = result.response.inferenceSource;
    // The origin is whatever the SDK reports. If it reports nothing we cannot claim either.
    let origin: InferenceOrigin;
    if (source === "on_device") origin = "on_device";
    else if (source === "in_cloud") origin = "in_cloud";
    else
      throw new InferenceError(
        "PROVIDER_ERROR",
        "The AI service did not report where the analysis ran, so the result was discarded rather than mislabelled.",
      );
    return {
      rawText: result.response.text(),
      origin,
      latencyMs: Math.round(performance.now() - started),
      // Which model answered: the requested cloud model id, or Chrome's built-in model.
      detail: origin === "in_cloud" ? (modelName ?? readConfig().cloudModel) : DEVICE_MODEL_LABEL,
    };
  } catch (e) {
    if (timeoutSignal.aborted && !signal.aborted)
      throw new InferenceError("TIMEOUT", "The analysis took too long and was stopped. Try again or use a shorter notice.", {
        cause: e,
        diagnostic: diagnose(e),
      });
    const mapped = mapError(e);
    // In device-only mode nothing goes to the cloud, so cloud-style labels ("quota", "App Check") would mislead:
    // e.g. Chrome reports a model download blocked by disk space as a QuotaExceededError.
    if (mode === "only_on_device" && mapped.code !== "CANCELLED" && !(e instanceof InferenceError))
      throw new InferenceError(
        "DEVICE_UNAVAILABLE",
        "This device could not complete the analysis with its on-device model. Nothing was sent to the cloud.",
        { cause: e, diagnostic: mapped.diagnostic },
      );
    throw mapped;
  }
}

/** Label for steps produced by Chrome's built-in model (the SDK does not report a model id on-device). */
export const DEVICE_MODEL_LABEL = "Chrome built-in model";

/** HTTP status carried by an SDK error, if any. Only a cloud call has one. */
function httpStatus(e: unknown): number | null {
  const x = e as { status?: number; customErrorData?: { status?: number } } | null;
  const s = x?.status ?? x?.customErrorData?.status;
  if (typeof s === "number") return s;
  const m = e instanceof Error ? /\[(\d{3})\b|\b(429|50[0-4])\b/.exec(e.message) : null;
  return m ? Number(m[1] ?? m[2]) : null;
}

/**
 * Should a failed attempt be retried once on the fallback Gemini model? Only when the failure came from the CLOUD
 * (HTTP 429/5xx, or a timeout of a cloud-only request), so the retry sends nothing the user had not already allowed.
 * Never for on-device-only requests. Exported for tests.
 */
export function shouldFallBack(mode: SdkMode, e: unknown): boolean {
  if (mode === "only_on_device") return false;
  if (e instanceof InferenceError && e.code === "CANCELLED") return false;
  const status = httpStatus((e as { cause?: unknown })?.cause ?? e) ?? httpStatus(e);
  if (status !== null) return status === 429 || (status >= 500 && status <= 599);
  return mode === "only_in_cloud" && e instanceof InferenceError && (e.code === "TIMEOUT" || e.code === "QUOTA");
}

/**
 * One prompt, with one retry on a SECOND GOOGLE GEMINI model through Firebase AI Logic when the cloud model is busy,
 * failing or slow. There is never a fallback to any non-Google provider (docs/07-future-build-roadmap.md §5).
 */
async function runPrompt(mode: SdkMode, kind: ModelKind, prompt: string, signal: AbortSignal): Promise<AnalyseOutcome> {
  try {
    return await runOnce(mode, kind, prompt, signal);
  } catch (e) {
    const fallback = readConfig().cloudFallbackModel;
    if (!fallback || signal.aborted || !shouldFallBack(mode, e)) throw e;
    // The first attempt already went to the cloud, which the user allowed; the retry goes to the same Google service.
    return await runOnce("only_in_cloud", kind, prompt, signal, fallback);
  }
}

/** Provider for a fixed SDK mode, or (no argument) the mode derived from the user's preference. */
export function createFirebaseProvider(fixedMode?: SdkMode): InferenceProvider {
  return {
    id: "firebase-hybrid",
    analyse(notice, { signal, preference, part }) {
      // On-device (single-turn) has no systemInstruction channel, so the rules travel in the prompt too.
      return runPrompt(fixedMode ?? modeFromPreference(preference), "plan", `${SYSTEM_INSTRUCTION}\n\n${buildUserPrompt(notice, part)}`, signal);
    },
    analyseSentence(sentence, title, { signal, preference }) {
      // One prepared model instance (cached per kind and mode); each prompt is a fresh single-turn session.
      return runPrompt(fixedMode ?? modeFromPreference(preference), "sentence", buildSentencePrompt(sentence, title), signal);
    },
    analyseBatch(sentences, title, { signal, preference }) {
      return runPrompt(fixedMode ?? modeFromPreference(preference), "batch", buildBatchPrompt(sentences, title), signal);
    },
    ask(notice, question, { signal, preference }) {
      return runPrompt(fixedMode ?? modeFromPreference(preference), "ask", buildAskPrompt(notice, question), signal);
    },
    reset() {
      resetDeviceSessions();
    },
  };
}

/**
 * Watchdog reset: forget the cached device-capable models, so the next prompt builds a new model object and the SDK
 * opens a new Chrome session (the old adapter's session is released with it). Cloud-only models are kept.
 */
export function resetDeviceSessions(): void {
  for (const key of [...models.keys()]) if (!key.includes(":only_in_cloud:")) models.delete(key);
}

/** Fetch the SDK code ahead of time (no initialisation, no data sent) so on-device analysis still works offline. */
export function preloadSdk(): void {
  void Promise.all([import("firebase/app"), import("firebase/app-check"), import("firebase/ai")]).catch(() => {});
}

const byMode = new Map<SdkMode, InferenceProvider>();
export function providerFor(mode: SdkMode): InferenceProvider {
  let p = byMode.get(mode);
  if (!p) byMode.set(mode, (p = createFirebaseProvider(mode)));
  return p;
}

export const firebaseHybridProvider: InferenceProvider = createFirebaseProvider();

/**
 * Transcribe an image (JPEG/PNG on-device or in the cloud) or an audio clip (cloud only) to plain text.
 * The origin is what the SDK reports. Accuracy is NOT checked by code; the UI must say so.
 */
export async function transcribeMedia(
  media: Blob,
  mode: SdkMode,
  signal: AbortSignal,
): Promise<{ text: string; origin: InferenceOrigin; latencyMs: number }> {
  if (mode === "only_on_device" && typeof (globalThis as { LanguageModel?: unknown }).LanguageModel === "undefined")
    throw new InferenceError("DEVICE_UNAVAILABLE", "This browser cannot run the on-device model. Nothing was sent.");
  const model = await getModel(mode, "transcribe");
  const bytes = new Uint8Array(await media.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const started = performance.now();
  const timeoutSignal = AbortSignal.timeout(timeoutFor(mode));
  try {
    const result = await abortable(
      model.generateContent([TRANSCRIBE_INSTRUCTION, { type: "inlineData", inlineData: { mimeType: media.type, data: btoa(bin) } }], { timeout: timeoutFor(mode) }),
      AbortSignal.any([signal, timeoutSignal]),
    );
    const source = result.response.inferenceSource;
    if (source !== "on_device" && source !== "in_cloud")
      throw new InferenceError("PROVIDER_ERROR", "The AI service did not report where the transcription ran, so it was discarded.");
    return { text: result.response.text().trim(), origin: source, latencyMs: Math.round(performance.now() - started) };
  } catch (e) {
    if (timeoutSignal.aborted && !signal.aborted) throw new InferenceError("TIMEOUT", "The transcription took too long and was stopped.");
    const mapped = mapError(e);
    if (mode === "only_on_device" && mapped.code !== "CANCELLED" && !(e instanceof InferenceError))
      throw new InferenceError("DEVICE_UNAVAILABLE", "This device could not transcribe the file with its on-device model. Nothing was sent to the cloud.", {
        cause: e,
        diagnostic: mapped.diagnostic,
      });
    throw mapped;
  }
}
