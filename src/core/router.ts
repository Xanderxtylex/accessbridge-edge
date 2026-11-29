/**
 * ModalityRouter policy: (input type, device capability, connectivity, user choice) -> processing path
 * plus the disclosure the user must see. Pure and deterministic; the UI only renders what this decides.
 *
 * Grounding in the installed SDK (firebase 13.4.0, @firebase/ai callCloudOrDevice):
 *  - PREFER_ON_DEVICE silently uses the cloud whenever the device model is not available.
 *  - ONLY_ON_DEVICE never contacts the cloud; it throws if the device model is not available.
 * So PREFER_ON_DEVICE is used only after the user has agreed to cloud fallback; otherwise ONLY_ON_DEVICE.
 */

export type InputKind = "text";
export type Processing = "auto" | "device" | "cloud";
export type DeviceState = "available" | "downloadable" | "downloading" | "unavailable" | "unsupported";
export type SdkMode = "prefer_on_device" | "only_on_device" | "only_in_cloud" | "prefer_in_cloud";

export interface RouteInput {
  input: InputKind;
  processing: Processing;
  device: DeviceState | null;
  online: boolean;
  /** The user has agreed that the notice may be sent to the cloud if this device cannot do the work. */
  cloudConsent: boolean;
}

export type Route =
  | { kind: "run"; sdkMode: SdkMode; chunked: boolean; reason: string; disclosure: Disclosure }
  | { kind: "confirm_cloud"; reason: string; disclosure: Disclosure }
  | { kind: "offer_device"; reason: string }
  | { kind: "blocked"; reason: string };

export type Disclosure = "none" | "stays_on_device" | "may_use_cloud" | "sent_to_cloud";

export const DISCLOSURE_TEXT: Record<Disclosure, string> = {
  none: "",
  stays_on_device: "Your notice stays on this device. Nothing is sent to Google's servers for the analysis.",
  may_use_cloud:
    "Your notice is analysed on this device when it can be. If this device cannot do it, your notice text is sent to Google's cloud AI service.",
  sent_to_cloud: "Your notice text will be sent to Google's cloud AI service (Gemini through Firebase AI Logic) to produce the checklist.",
};

const deviceUsable = (d: DeviceState | null) => d === "available" || d === "downloadable" || d === "downloading";

export function route(r: RouteInput): Route {
  const usable = deviceUsable(r.device);

  if (r.processing === "cloud") {
    if (r.online)
      return { kind: "run", sdkMode: "only_in_cloud", chunked: false, reason: "You chose cloud processing.", disclosure: "sent_to_cloud" };
    if (r.device === "available")
      return { kind: "offer_device", reason: "You're offline, but this device can analyse your notice." };
    return { kind: "blocked", reason: "You appear to be offline, and this device cannot run the on-device model. Cloud analysis needs a connection; nothing was sent." };
  }

  if (r.processing === "device") {
    if (!usable)
      return { kind: "blocked", reason: "Not supported on this device: Chrome's on-device model is not available here. Choose Automatic or Cloud to continue." };
    if (!r.online && r.device !== "available")
      return { kind: "blocked", reason: "The on-device model still needs to download, and you appear to be offline." };
    return { kind: "run", sdkMode: "only_on_device", chunked: true, reason: "You chose on-device processing.", disclosure: "stays_on_device" };
  }

  // auto
  if (usable && (r.online || r.device === "available")) {
    if (!r.online)
      return { kind: "run", sdkMode: "only_on_device", chunked: true, reason: "You're offline, so the notice is analysed on this device.", disclosure: "stays_on_device" };
    return r.cloudConsent
      ? { kind: "run", sdkMode: "prefer_on_device", chunked: true, reason: "This device can run the model; the cloud is used only if it cannot, as you allowed.", disclosure: "may_use_cloud" }
      : { kind: "run", sdkMode: "only_on_device", chunked: true, reason: "This device can run the model, so the notice stays here.", disclosure: "stays_on_device" };
  }
  if (!r.online)
    return { kind: "blocked", reason: "You appear to be offline, and this device cannot run the on-device model. Nothing was sent." };
  return r.cloudConsent
    ? { kind: "run", sdkMode: "only_in_cloud", chunked: false, reason: "This device cannot run the on-device model, so the cloud is used, as you allowed.", disclosure: "sent_to_cloud" }
    : { kind: "confirm_cloud", reason: "This device cannot run Chrome's on-device model.", disclosure: "sent_to_cloud" };
}

/** What to offer after a run fails. Never retries anything by itself. */
export function recoveryFor(
  errorCode: string,
  ctx: { sdkMode: SdkMode; device: DeviceState | null; online: boolean },
): { kind: "offer_device"; reason: string } | { kind: "offer_cloud"; reason: string } | null {
  const networkFailure = errorCode === "OFFLINE" || errorCode === "NETWORK";
  if (ctx.sdkMode === "only_in_cloud" && networkFailure && ctx.device === "available")
    return { kind: "offer_device", reason: "You're offline, but this device can analyse your notice." };
  if (ctx.sdkMode === "only_on_device" && ctx.online && (errorCode === "DEVICE_UNAVAILABLE" || errorCode === "PROVIDER_ERROR" || errorCode === "TIMEOUT"))
    return { kind: "offer_cloud", reason: "This device could not complete the analysis." };
  return null;
}

/* ------------------------------------------------------------------ */
/* Media inputs: step 1 turns the file into text                        */
/* ------------------------------------------------------------------ */

export type MediaKind = "image" | "audio";

export interface MediaRouteInput {
  media: MediaKind;
  processing: Processing;
  device: DeviceState | null;
  /** The on-device model accepts image input here (probed with LanguageModel.availability). */
  deviceImageInput: boolean;
  online: boolean;
  cloudConsent: boolean;
}

export type MediaRoute =
  | { kind: "device_model"; sdkMode: "only_on_device"; reason: string }
  | { kind: "local_ocr"; reason: string; cloudOffer: boolean }
  | { kind: "cloud"; sdkMode: "only_in_cloud"; reason: string }
  | { kind: "confirm_cloud"; reason: string }
  | { kind: "queue"; reason: string }
  | { kind: "blocked"; reason: string };

/**
 * Images: the on-device model when it accepts images; otherwise local OCR (always on this device, works offline);
 * the cloud only when chosen or agreed. Audio: cloud only (no on-device audio path on the web), always disclosed;
 * offline it can be saved locally to send later, after asking again.
 */
export function routeMedia(r: MediaRouteInput): MediaRoute {
  if (r.media === "audio") {
    if (r.processing === "device")
      return { kind: "blocked", reason: "Not supported on this device: voice notes can only be transcribed in the cloud. Choose Automatic or Cloud to continue." };
    if (!r.online) return { kind: "queue", reason: "You're offline. Voice notes need the cloud to be transcribed. You can save it on this device and send it later." };
    return r.processing === "cloud" || r.cloudConsent
      ? { kind: "cloud", sdkMode: "only_in_cloud", reason: "Voice notes are transcribed in the cloud." }
      : { kind: "confirm_cloud", reason: "Voice notes can only be transcribed in the cloud." };
  }
  if (r.processing === "cloud") {
    if (r.online) return { kind: "cloud", sdkMode: "only_in_cloud", reason: "You chose cloud processing." };
    return { kind: "local_ocr", reason: "You're offline, so the text is read on this device instead.", cloudOffer: false };
  }
  if (r.device === "available" && r.deviceImageInput)
    return { kind: "device_model", sdkMode: "only_on_device", reason: "This device's AI model reads the image; it stays here." };
  return {
    kind: "local_ocr",
    reason: "The text is read on this device by local text recognition; the image stays here.",
    cloudOffer: r.online && r.processing === "auto",
  };
}

/** Basic mode (no AI steps) applies when no on-device model can run and the cloud is not an option right now. */
export function basicModeApplies(r: { device: DeviceState | null; online: boolean; declinedCloud: boolean; processing: Processing }): boolean {
  if (r.device === "available") return false;
  return !r.online || r.declinedCloud || r.processing === "device";
}
