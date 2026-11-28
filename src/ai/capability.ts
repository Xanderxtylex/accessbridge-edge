/**
 * Real capability probe for Chrome's built-in model (Prompt API), which is what
 * Firebase AI Logic's on-device path uses. Nothing here is simulated: if the
 * browser does not expose the API, we say so.
 */

export type DeviceModelStatus = "available" | "downloadable" | "downloading" | "unavailable" | "unsupported";

interface LanguageModelGlobal {
  availability(options?: unknown): Promise<"available" | "downloadable" | "downloading" | "unavailable">;
}

export interface CapabilityReport {
  status: DeviceModelStatus;
  /** Plain-language explanation shown to the user. */
  explanation: string;
  browser: string;
}

export function browserSummary(): string {
  if (typeof navigator === "undefined") return "server";
  const m = /(Chrome|Chromium|Edg|Firefox|Safari)\/(\d+)/.exec(navigator.userAgent);
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? "mobile" : "desktop";
  return m ? `${m[1]} ${m[2]} (${mobile})` : `unknown browser (${mobile})`;
}

export async function probeDeviceModel(): Promise<CapabilityReport> {
  const browser = browserSummary();
  const lm = (globalThis as unknown as { LanguageModel?: LanguageModelGlobal }).LanguageModel;
  if (!lm || typeof lm.availability !== "function") {
    return {
      status: "unsupported",
      browser,
      explanation:
        "This browser does not expose Chrome's built-in AI model (it needs desktop Chrome 139 or later with the feature enabled). Analysis will use the cloud.",
    };
  }
  try {
    const status = await lm.availability({
      expectedInputs: [{ type: "text", languages: ["en"] }],
      expectedOutputs: [{ type: "text", languages: ["en"] }],
    });
    const explanation = {
      available: "The on-device model is ready on this computer.",
      downloadable: "The on-device model can be downloaded to this computer. Choose “Prepare on-device model” to start the download.",
      downloading: "The on-device model is still downloading.",
      unavailable: "This computer cannot run Chrome's on-device model (hardware, storage or settings). Analysis will use the cloud.",
    }[status];
    return { status, browser, explanation };
  } catch {
    return { status: "unavailable", browser, explanation: "Could not check the on-device model. Analysis will use the cloud." };
  }
}

/**
 * Does the on-device model accept IMAGE input here? Probed, never assumed. Firebase's web hybrid docs list JPEG/PNG
 * on-device image input (and, as of the docs read 2026-11-28, a Chrome flag for multimodal input).
 */
export async function probeDeviceImageInput(): Promise<boolean> {
  const lm = (globalThis as unknown as { LanguageModel?: LanguageModelGlobal }).LanguageModel;
  if (!lm) return false;
  try {
    const s = await lm.availability({
      expectedInputs: [{ type: "text", languages: ["en"] }, { type: "image" }],
      expectedOutputs: [{ type: "text", languages: ["en"] }],
    });
    return s === "available";
  } catch {
    return false;
  }
}
