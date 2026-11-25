import { readConfig } from "./config";
import { buildUserPrompt, SYSTEM_INSTRUCTION } from "./prompt";
import {
  type AnalyseOptions,
  type AnalyseOutcome,
  InferenceError,
  type InferenceOrigin,
  type InferenceProvider,
} from "./types";
import { PROPOSAL_JSON_SCHEMA } from "@/domain/schema";

const REQUEST_TIMEOUT_MS = 60_000;

type GenerativeModel = import("firebase/ai").GenerativeModel;

let modelPromise: Promise<{ model: GenerativeModel; preference: string }> | null = null;
let modelPreference: string | null = null;

function isLocalHost(): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(globalThis.location?.hostname ?? "");
}

/** Initialise Firebase, App Check and the hybrid model lazily, in the browser only. */
async function getModel(preference: AnalyseOptions["preference"]): Promise<GenerativeModel> {
  if (typeof window === "undefined") {
    throw new InferenceError("PROVIDER_ERROR", "AI analysis runs in your browser, not on the server.");
  }
  if (modelPromise && modelPreference === preference) return (await modelPromise).model;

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

  modelPreference = preference;
  modelPromise = (async () => {
    const [{ getApps, initializeApp }, { initializeAppCheck, ReCaptchaEnterpriseProvider }, ai] = await Promise.all([
      import("firebase/app"),
      import("firebase/app-check"),
      import("firebase/ai"),
    ]);
    const app = getApps()[0] ?? initializeApp(cfg.firebase!);

    if (process.env.NODE_ENV !== "production" && cfg.appCheck.kind === "debug" && isLocalHost()) {
      // Debug provider: Firebase prints a token in the console to register under App Check > Manage debug tokens.
      (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    if (!(globalThis as { __abAppCheck?: boolean }).__abAppCheck) {
      initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(
          cfg.appCheck.kind === "recaptcha-enterprise" ? cfg.appCheck.siteKey : "debug-placeholder-unused",
        ),
        isTokenAutoRefreshEnabled: true,
      });
      (globalThis as { __abAppCheck?: boolean }).__abAppCheck = true;
    }

    const aiInstance = ai.getAI(app, { backend: new ai.GoogleAIBackend() });
    const model = ai.getGenerativeModel(aiInstance, {
      mode: preference === "cloud_only" ? ai.InferenceMode.ONLY_IN_CLOUD : ai.InferenceMode.PREFER_ON_DEVICE,
      onDeviceParams: {
        createOptions: {
          expectedInputs: [{ type: "text", languages: ["en"] }],
          expectedOutputs: [{ type: "text", languages: ["en"] }],
        },
        promptOptions: { responseConstraint: PROPOSAL_JSON_SCHEMA },
      },
      inCloudParams: {
        model: cfg.cloudModel,
        systemInstruction: SYSTEM_INSTRUCTION,
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          responseJsonSchema: PROPOSAL_JSON_SCHEMA as unknown as Record<string, unknown>,
        },
      },
    });
    return { model, preference };
  })();
  try {
    return (await modelPromise).model;
  } catch (e) {
    modelPromise = null;
    modelPreference = null;
    throw mapError(e);
  }
}

/** Download/initialise Chrome's on-device model. Must be called from a user gesture. */
export async function prepareDeviceModel(onProgress: (fraction: number) => void): Promise<void> {
  const model = await getModel("prefer_on_device");
  try {
    await model.initializeDeviceModel(onProgress);
  } catch (e) {
    throw new InferenceError(
      "DEVICE_UNAVAILABLE",
      "The on-device model could not be prepared on this computer. Analysis will use the cloud instead.",
      { cause: e },
    );
  }
}

function mapError(e: unknown): InferenceError {
  if (e instanceof InferenceError) return e;
  const msg = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  if (typeof navigator !== "undefined" && navigator.onLine === false)
    return new InferenceError("OFFLINE", "You appear to be offline. Cloud analysis needs a connection; nothing was sent.", { cause: e });
  if (/abort/i.test(msg)) return new InferenceError("CANCELLED", "The analysis was cancelled.", { cause: e });
  if (/app.?check|appcheck|attestation|recaptcha/i.test(msg))
    return new InferenceError("APP_CHECK_REJECTED", "The AI service rejected this app's App Check token, so no analysis was produced.", { cause: e });
  if (/429|quota|rate|resource.?exhausted/i.test(msg))
    return new InferenceError("QUOTA", "The AI service is busy or its free quota is used up. Try again later.", { cause: e });
  return new InferenceError("PROVIDER_ERROR", "The AI service could not complete the analysis. No checklist was produced.", { cause: e });
}

function abortable<T>(p: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new InferenceError("CANCELLED", "The analysis was cancelled."));
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    p.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

export const firebaseHybridProvider: InferenceProvider = {
  id: "firebase-hybrid",
  async analyse(notice, { signal, preference }): Promise<AnalyseOutcome> {
    const model = await getModel(preference);
    const started = performance.now();
    const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    try {
      const result = await abortable(
        model.generateContent(
          // On-device (single-turn) has no systemInstruction channel, so the rules travel in the prompt too.
          `${SYSTEM_INSTRUCTION}\n\n${buildUserPrompt(notice)}`,
          { timeout: REQUEST_TIMEOUT_MS },
        ),
        AbortSignal.any([signal, timeoutSignal]),
      );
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
      return { rawText: result.response.text(), origin, latencyMs: Math.round(performance.now() - started) };
    } catch (e) {
      if (timeoutSignal.aborted && !signal.aborted)
        throw new InferenceError("TIMEOUT", "The analysis took too long and was stopped. Try again or use a shorter notice.", { cause: e });
      throw mapError(e);
    }
  },
};
