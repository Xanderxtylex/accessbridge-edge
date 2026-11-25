/**
 * Public Firebase web configuration. These values are NOT secrets (they
 * identify the project; access is controlled by App Check and quotas), but
 * they are still supplied through the environment rather than committed.
 * NEXT_PUBLIC_* must be referenced literally so Next.js can inline them.
 */
export interface FirebasePublicConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  messagingSenderId?: string;
}

export interface AiRuntimeConfig {
  firebase: FirebasePublicConfig | null;
  missing: string[];
  appCheck:
    | { kind: "recaptcha-enterprise"; siteKey: string }
    | { kind: "debug" }
    | { kind: "none" };
  cloudModel: string;
}

export function readConfig(): AiRuntimeConfig {
  const env = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  };
  const missing = (["apiKey", "authDomain", "projectId", "appId"] as const)
    .filter((k) => !env[k])
    .map((k) => `NEXT_PUBLIC_FIREBASE_${k.replace(/[A-Z]/g, (c) => "_" + c).toUpperCase()}`);

  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY;
  // The debug provider can never exist in a production build: NODE_ENV is inlined at build time,
  // so this branch (and the debug-token code in firebase.ts) is removed from deployed bundles.
  const debug = process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_APPCHECK_DEBUG === "1";

  return {
    firebase:
      missing.length === 0
        ? {
            apiKey: env.apiKey!,
            authDomain: env.authDomain!,
            projectId: env.projectId!,
            appId: env.appId!,
            messagingSenderId: env.messagingSenderId,
          }
        : null,
    missing,
    // Debug wins when it is (build-time) allowed: on localhost the reCAPTCHA key's domain list rejects the origin.
    // In production builds `debug` is always false, so the site key is used.
    appCheck: debug ? { kind: "debug" } : siteKey ? { kind: "recaptcha-enterprise", siteKey } : { kind: "none" },
    cloudModel: process.env.NEXT_PUBLIC_CLOUD_MODEL || "gemini-3.5-flash-lite",
  };
}
