import { afterEach, describe, expect, it, vi } from "vitest";
import { readConfig } from "@/ai/config";

const FIREBASE = {
  NEXT_PUBLIC_FIREBASE_API_KEY: "k",
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "d",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: "p",
  NEXT_PUBLIC_FIREBASE_APP_ID: "a",
};
afterEach(() => vi.unstubAllEnvs());
const set = (env: Record<string, string>) => {
  for (const [k, v] of Object.entries({ NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY: "", NEXT_PUBLIC_APPCHECK_DEBUG: "", ...FIREBASE, ...env })) vi.stubEnv(k, v);
};

describe("App Check provider selection", () => {
  it("development with debug flag AND a site key: debug wins (localhost is not in the reCAPTCHA domain list)", () => {
    set({ NODE_ENV: "development", NEXT_PUBLIC_APPCHECK_DEBUG: "1", NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY: "site" });
    expect(readConfig().appCheck.kind).toBe("debug");
  });
  it("PRODUCTION ignores the debug flag even if it is set, and uses the site key", () => {
    set({ NODE_ENV: "production", NEXT_PUBLIC_APPCHECK_DEBUG: "1", NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY: "site" });
    expect(readConfig().appCheck).toEqual({ kind: "recaptcha-enterprise", siteKey: "site" });
  });
  it("PRODUCTION with only the debug flag has no App Check, so no AI call is allowed", () => {
    set({ NODE_ENV: "production", NEXT_PUBLIC_APPCHECK_DEBUG: "1" });
    expect(readConfig().appCheck.kind).toBe("none");
  });
  it("site key only → reCAPTCHA; nothing → none", () => {
    set({ NODE_ENV: "development", NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY: "site" });
    expect(readConfig().appCheck.kind).toBe("recaptcha-enterprise");
    set({ NODE_ENV: "development" });
    expect(readConfig().appCheck.kind).toBe("none");
  });
  it("reports missing Firebase variable NAMES only", () => {
    set({ NODE_ENV: "development" });
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_APP_ID", "");
    const c = readConfig();
    expect(c.firebase).toBeNull();
    expect(c.missing).toEqual(["NEXT_PUBLIC_FIREBASE_APP_ID"]);
  });
});
