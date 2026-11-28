import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The adapter's job: report the origin the SDK reports (never what the user
 * asked for), and fail honestly. The Firebase SDK is mocked here, so these
 * tests prove OUR mapping logic, not that Firebase works (see the live evidence).
 */
const sdk = vi.hoisted(() => ({
  inferenceSource: "in_cloud" as string | undefined,
  generate: null as null | ((model?: string) => Promise<unknown>),
  calls: [] as (string | undefined)[],
  init: null as null | (() => Promise<void>),
  modes: [] as string[],
  appCheckCalls: 0,
}));

vi.mock("firebase/app", () => ({ getApps: () => [], initializeApp: () => ({}) }));
vi.mock("firebase/app-check", () => ({
  initializeAppCheck: () => {
    sdk.appCheckCalls++;
  },
  ReCaptchaEnterpriseProvider: class {},
}));
vi.mock("firebase/ai", () => ({
  getAI: () => ({}),
  GoogleAIBackend: class {},
  InferenceMode: {
    PREFER_ON_DEVICE: "prefer_on_device",
    ONLY_ON_DEVICE: "only_on_device",
    ONLY_IN_CLOUD: "only_in_cloud",
    PREFER_IN_CLOUD: "prefer_in_cloud",
  },
  getGenerativeModel: (_ai: unknown, p: { mode: string; inCloudParams?: { model?: string } }) => {
    sdk.modes.push(p.mode);
    const model = p.inCloudParams?.model;
    return {
      initializeDeviceModel: () => (sdk.init ? sdk.init() : Promise.resolve()),
      generateContent: async () => {
        sdk.calls.push(model);
        if (sdk.generate) return sdk.generate(model);
        return { response: { inferenceSource: sdk.inferenceSource, text: () => '{"tasks":[],"unknowns":[]}' } };
      },
    };
  },
}));

const ENV = {
  NEXT_PUBLIC_FIREBASE_API_KEY: "test-not-a-real-key",
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "x.firebaseapp.com",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: "x",
  NEXT_PUBLIC_FIREBASE_APP_ID: "1:1:web:1",
  NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY: "site-key",
};
const opts = () => ({ signal: new AbortController().signal, preference: "prefer_on_device" as const });

async function load(env: Record<string, string | undefined> = ENV) {
  vi.resetModules();
  for (const k of Object.keys(ENV)) delete process.env[k];
  delete process.env.NEXT_PUBLIC_APPCHECK_DEBUG;
  for (const [k, v] of Object.entries(env)) if (v !== undefined) process.env[k] = v;
  return import("@/ai/firebase");
}

beforeEach(() => {
  sdk.inferenceSource = "in_cloud";
  sdk.generate = null;
  sdk.init = null;
  sdk.modes = [];
  sdk.calls = [];
  delete process.env.NEXT_PUBLIC_CLOUD_FALLBACK_MODEL;
  sdk.appCheckCalls = 0;
  vi.stubGlobal("window", {});
  vi.stubGlobal("self", {});
  delete (globalThis as { __abAppCheck?: boolean }).__abAppCheck;
});
afterEach(() => vi.unstubAllGlobals());

describe("origin badge comes only from the SDK's inferenceSource", () => {
  it.each([
    ["on_device", "on_device"],
    ["in_cloud", "in_cloud"],
  ])("SDK says %s → origin %s", async (src, expected) => {
    sdk.inferenceSource = src;
    const { firebaseHybridProvider } = await load();
    const r = await firebaseHybridProvider.analyse("n", opts());
    expect(r.origin).toBe(expected);
  });

  it("PREFER_ON_DEVICE that fell back to cloud is reported as cloud, not on-device", async () => {
    sdk.inferenceSource = "in_cloud"; // user asked for device, SDK fell back
    const { firebaseHybridProvider } = await load();
    const r = await firebaseHybridProvider.analyse("n", { ...opts(), preference: "prefer_on_device" });
    expect(sdk.modes).toContain("prefer_on_device");
    expect(r.origin).toBe("in_cloud");
  });

  it("an SDK result with no inferenceSource is discarded, never mislabelled", async () => {
    sdk.inferenceSource = undefined;
    const { firebaseHybridProvider } = await load();
    await expect(firebaseHybridProvider.analyse("n", opts())).rejects.toMatchObject({ code: "PROVIDER_ERROR" });
  });

  it("cloud_only preference requests ONLY_IN_CLOUD mode", async () => {
    const { firebaseHybridProvider } = await load();
    await firebaseHybridProvider.analyse("n", { ...opts(), preference: "cloud_only" });
    expect(sdk.modes).toEqual(["only_in_cloud"]);
  });
});

describe("honest failure paths", () => {
  it("missing Firebase env → NOT_CONFIGURED and no SDK call", async () => {
    const { firebaseHybridProvider } = await load({});
    await expect(firebaseHybridProvider.analyse("n", opts())).rejects.toMatchObject({ code: "NOT_CONFIGURED" });
    expect(sdk.modes).toEqual([]);
  });

  it("no App Check configured → APP_CHECK_MISSING, nothing sent", async () => {
    const { firebaseHybridProvider } = await load({ ...ENV, NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY: undefined });
    await expect(firebaseHybridProvider.analyse("n", opts())).rejects.toMatchObject({ code: "APP_CHECK_MISSING" });
    expect(sdk.modes).toEqual([]);
  });

  it("App Check rejection from the service → APP_CHECK_REJECTED", async () => {
    sdk.generate = async () => {
      throw new Error("AI: Firebase App Check token is invalid (403)");
    };
    const { firebaseHybridProvider } = await load();
    await expect(firebaseHybridProvider.analyse("n", opts())).rejects.toMatchObject({ code: "APP_CHECK_REJECTED" });
  });

  it("quota / 429 → QUOTA", async () => {
    sdk.generate = async () => {
      throw new Error("429 RESOURCE_EXHAUSTED quota");
    };
    const { firebaseHybridProvider } = await load();
    await expect(firebaseHybridProvider.analyse("n", opts())).rejects.toMatchObject({ code: "QUOTA" });
  });

  it("unknown cloud error → PROVIDER_ERROR with a safe message (no raw text)", async () => {
    sdk.generate = async () => {
      throw new Error("internal apiKey=AIzaSECRET failure");
    };
    const { firebaseHybridProvider } = await load();
    const e = await firebaseHybridProvider.analyse("n", opts()).catch((x) => x);
    expect(e.code).toBe("PROVIDER_ERROR");
    expect(e.userMessage).not.toMatch(/AIza|SECRET/);
  });

  it("user cancel → CANCELLED", async () => {
    const ctrl = new AbortController();
    sdk.generate = () => new Promise(() => {}); // never resolves
    const { firebaseHybridProvider } = await load();
    const p = firebaseHybridProvider.analyse("n", { signal: ctrl.signal, preference: "prefer_on_device" });
    setTimeout(() => ctrl.abort(), 20);
    await expect(p).rejects.toMatchObject({ code: "CANCELLED" });
  });

  it("on-device model download refused or incomplete → DEVICE_UNAVAILABLE", async () => {
    sdk.init = async () => {
      throw new Error("NotAllowedError: download requires user activation");
    };
    const { prepareDeviceModel } = await load();
    await expect(prepareDeviceModel(() => {})).rejects.toMatchObject({ code: "DEVICE_UNAVAILABLE" });
  });

  it("offline → OFFLINE", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    sdk.generate = async () => {
      throw new Error("fetch failed");
    };
    const { firebaseHybridProvider } = await load();
    await expect(firebaseHybridProvider.analyse("n", opts())).rejects.toMatchObject({ code: "OFFLINE" });
  });
});

describe("capability probe is honest", () => {
  it("no LanguageModel global → unsupported (never pretends)", async () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 Firefox/130.0" });
    delete (globalThis as { LanguageModel?: unknown }).LanguageModel;
    const { probeDeviceModel } = await import("@/ai/capability");
    expect((await probeDeviceModel()).status).toBe("unsupported");
  });
  it("availability() throws → unavailable", async () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 Chrome/157.0.0.0" });
    vi.stubGlobal("LanguageModel", {
      availability: async () => {
        throw new Error("boom");
      },
    });
    const { probeDeviceModel } = await import("@/ai/capability");
    expect((await probeDeviceModel()).status).toBe("unavailable");
  });
  it("passes through the browser's own status", async () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 Chrome/157.0.0.0" });
    for (const s of ["available", "downloadable", "downloading", "unavailable"] as const) {
      vi.stubGlobal("LanguageModel", { availability: async () => s });
      const { probeDeviceModel } = await import("@/ai/capability");
      expect((await probeDeviceModel()).status).toBe(s);
    }
  });
});

describe("all four SDK modes and safe diagnostics", () => {
  it.each(["only_on_device", "prefer_on_device", "only_in_cloud", "prefer_in_cloud"] as const)("fixed mode %s is requested from the SDK", async (mode) => {
    vi.stubGlobal("LanguageModel", { availability: async () => "available" });
    const { createFirebaseProvider } = await load();
    await createFirebaseProvider(mode).analyse("n", opts());
    expect(sdk.modes).toEqual([mode]);
  });

  it("only_on_device refuses BEFORE calling the SDK when the browser has no LanguageModel (the SDK would use the cloud)", async () => {
    const { createFirebaseProvider } = await load();
    await expect(createFirebaseProvider("only_on_device").analyse("n", opts())).rejects.toMatchObject({ code: "DEVICE_UNAVAILABLE" });
    expect(sdk.modes).toEqual([]);
  });

  it("a device-only failure is labelled DEVICE_UNAVAILABLE, never cloud quota", async () => {
    vi.stubGlobal("LanguageModel", { availability: async () => "available" });
    sdk.generate = async () => {
      throw Object.assign(new Error("The model could not run"), { name: "QuotaExceededError" });
    };
    const { createFirebaseProvider } = await load();
    await expect(createFirebaseProvider("only_on_device").analyse("n", opts())).rejects.toMatchObject({ code: "DEVICE_UNAVAILABLE" });
    await expect(createFirebaseProvider("only_in_cloud").analyse("n", opts())).rejects.toMatchObject({ code: "QUOTA" });
  });

  it("a failed fetch is a NETWORK error", async () => {
    sdk.generate = async () => {
      throw new TypeError("Failed to fetch");
    };
    const { createFirebaseProvider } = await load();
    await expect(createFirebaseProvider("only_in_cloud").analyse("n", opts())).rejects.toMatchObject({ code: "NETWORK" });
  });

  it("device-model initialisation is skipped for cloud-only and runs for device modes", async () => {
    let inits = 0;
    sdk.init = async () => {
      inits++;
    };
    const { prepareDeviceModel } = await load();
    await prepareDeviceModel(() => {}, "only_in_cloud");
    expect(inits).toBe(0);
    await prepareDeviceModel(() => {}, "only_on_device");
    expect(inits).toBe(1);
  });

  it("diagnose() never exposes keys, request URLs or ids", async () => {
    const { diagnose } = await load();
    const e = Object.assign(new Error("fetch to https://x.googleapis.com/v1/models?key=AIza" + "B".repeat(35) + " id 123e4567-e89b-42d3-a456-426614174000 failed"), { code: "fetch-error", status: 403 });
    const d = diagnose(e);
    expect(d).toContain("code=fetch-error");
    expect(d).toContain("status=403");
    expect(d).not.toMatch(/AIza|googleapis|123e4567/);
  });

  it("the SDK failure diagnostic is attached to the InferenceError but the user message stays generic", async () => {
    sdk.generate = async () => {
      throw Object.assign(new Error("Firebase App Check token invalid"), { status: 403 });
    };
    const { firebaseHybridProvider } = await load();
    const e = await firebaseHybridProvider.analyse("n", opts()).catch((x) => x);
    expect(e.code).toBe("APP_CHECK_REJECTED");
    expect(e.diagnostic).toContain("status=403");
    expect(e.userMessage).not.toMatch(/403|token invalid/);
  });
});

describe("error classification is precise", () => {
  it.each([
    ["failed to generate content from the model", "PROVIDER_ERROR"],
    ["the generation was moderated", "PROVIDER_ERROR"],
    ["HTTP 429 Too Many Requests", "QUOTA"],
    ["RESOURCE_EXHAUSTED: quota exceeded", "QUOTA"],
    ["rate limit reached", "QUOTA"],
  ])("%s → %s", async (message, code) => {
    sdk.generate = async () => {
      throw new Error(message);
    };
    const { firebaseHybridProvider } = await load();
    const e = await firebaseHybridProvider.analyse("n", opts()).catch((x) => x);
    expect(e.code).toBe(code);
  });
});

describe("cloud model fallback: one retry on a second Gemini model, Google only", () => {
  const ok = (model?: string) => ({ response: { inferenceSource: "in_cloud", text: () => '{"tasks":[],"unknowns":[]}' }, model });
  const cloud = () => ({ signal: new AbortController().signal, preference: "cloud_only" as const });

  it("429 on the primary → one retry on gemini-3.6-flash, labelled with the model that answered", async () => {
    sdk.generate = async (m) => {
      if (m === "gemini-3.5-flash-lite") throw Object.assign(new Error("[429] RESOURCE_EXHAUSTED"), { customErrorData: { status: 429 } });
      return ok(m);
    };
    const { firebaseHybridProvider } = await load();
    const r = await firebaseHybridProvider.analyse("n", cloud());
    expect(sdk.calls).toEqual(["gemini-3.5-flash-lite", "gemini-3.6-flash"]);
    expect(r.origin).toBe("in_cloud");
    expect(r.detail).toBe("gemini-3.6-flash");
  });

  it("503 → retry; second failure is reported, no third attempt", async () => {
    sdk.generate = async () => {
      throw Object.assign(new Error("[503] unavailable"), { customErrorData: { status: 503 } });
    };
    const { firebaseHybridProvider } = await load();
    await expect(firebaseHybridProvider.analyse("n", cloud())).rejects.toBeTruthy();
    expect(sdk.calls).toHaveLength(2);
  });

  it("400 / App Check rejection → no retry", async () => {
    sdk.generate = async () => {
      throw Object.assign(new Error("[401] App Check token invalid"), { customErrorData: { status: 401 } });
    };
    const { firebaseHybridProvider } = await load();
    await expect(firebaseHybridProvider.analyse("n", cloud())).rejects.toMatchObject({ code: "APP_CHECK_REJECTED" });
    expect(sdk.calls).toHaveLength(1);
  });

  it("success on the primary is labelled with the primary model; on-device with the device label", async () => {
    const { firebaseHybridProvider, DEVICE_MODEL_LABEL } = await load();
    expect((await firebaseHybridProvider.analyse("n", cloud())).detail).toBe("gemini-3.5-flash-lite");
    sdk.inferenceSource = "on_device";
    expect((await firebaseHybridProvider.analyse("n", opts())).detail).toBe(DEVICE_MODEL_LABEL);
  });

  it("device-only requests never fall back to the cloud", async () => {
    const { shouldFallBack } = await load();
    expect(shouldFallBack("only_on_device", Object.assign(new Error("x"), { status: 503 }))).toBe(false);
  });

  it("configurable; 'none' disables; a non-Gemini id is refused", async () => {
    const { fallbackModel } = await import("@/ai/config");
    expect(fallbackModel(undefined)).toBe("gemini-3.6-flash");
    expect(fallbackModel("gemini-3.8-flash")).toBe("gemini-3.8-flash");
    expect(fallbackModel("none")).toBeNull();
    expect(fallbackModel("gpt-5")).toBeNull();
    expect(fallbackModel("claude-x")).toBeNull();
    process.env.NEXT_PUBLIC_CLOUD_FALLBACK_MODEL = "none";
    sdk.generate = async () => {
      throw Object.assign(new Error("[429] busy"), { customErrorData: { status: 429 } });
    };
    const { firebaseHybridProvider } = await load({ ...ENV, NEXT_PUBLIC_CLOUD_FALLBACK_MODEL: "none" });
    await expect(firebaseHybridProvider.analyse("n", cloud())).rejects.toMatchObject({ code: "QUOTA" });
    expect(sdk.calls).toHaveLength(1);
  });
});
