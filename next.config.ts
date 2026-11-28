import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function config(phase: string): NextConfig {
  return {
    // `page.dev.tsx` (the developer probe at /dev/hybrid) is a route ONLY under `next dev`.
    // In production builds the extension is not registered, so that route and its code do not exist.
    pageExtensions: phase === PHASE_DEVELOPMENT_SERVER ? ["tsx", "ts", "jsx", "js", "dev.tsx"] : ["tsx", "ts", "jsx", "js"],
    // Dev server only (Next.js 16.4.6 docs: logging.browserToTerminal; 'warn' by default). Forwarding browser console
    // output to the terminal could leak the App Check debug token into terminal buffers, so it is OFF.
    // Not applied to production builds, where the option has no effect.
    // ALSO required: even with browserToTerminal=false, Next's dev file logger still writes every browser console
    // entry to .next/dev/logs/next-development.log while the dev MCP server is enabled (default true;
    // file-logger.js isEnabled() = mcpServer && initialised). That file previously captured App Check debug tokens.
    ...(phase === PHASE_DEVELOPMENT_SERVER
      ? { logging: { browserToTerminal: false }, experimental: { mcpServer: false } }
      : {}),
    async headers() {
      return [
        {
          source: "/sw.js",
          headers: [
            { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
            { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          ],
        },
      ];
    },
    turbopack: {
      rules: {
        "*.css": {
          loaders: ["@tailwindcss/turbopack"],
          as: "*.css",
        },
      },
    },
  };
}
