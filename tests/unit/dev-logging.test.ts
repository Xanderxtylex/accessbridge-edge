import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants";
import nextConfig from "../../next.config";

/**
 * Why this exists: Next.js's dev server copies browser console output to the terminal
 * (logging.browserToTerminal) AND to .next/dev/logs/next-development.log while the dev MCP server is enabled
 * (experimental.mcpServer, default true). The Firebase App Check debug token is printed to the console, so both
 * channels must stay off in development. Failure output below names files only, never matched text.
 */
describe("dev server must not copy browser console output anywhere", () => {
  const dev = nextConfig(PHASE_DEVELOPMENT_SERVER);
  it("logging.browserToTerminal is false in development (not 'warn', 'error' or true)", () => {
    expect(dev.logging).toEqual({ browserToTerminal: false });
  });
  it("experimental.mcpServer is false in development (this is what stops the dev log file)", () => {
    expect(dev.experimental?.mcpServer).toBe(false);
  });
  it("production config does not enable either forwarding channel", () => {
    const prod = nextConfig(PHASE_PRODUCTION_BUILD);
    expect(prod.logging).toBeUndefined();
    expect(prod.experimental?.mcpServer).not.toBe(true);
  });
  it("the developer probe route exists only in the dev phase", () => {
    expect(dev.pageExtensions).toContain("dev.tsx");
    expect(nextConfig(PHASE_PRODUCTION_BUILD).pageExtensions).not.toContain("dev.tsx");
  });
});

// A "debug token" phrase followed within 80 characters by a UUID-shaped string.
const LEAK = /debug token[\s\S]{0,80}?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const root = path.resolve(import.meta.dirname, "../..");

function filesWithLeak(dirs: string[]): string[] {
  const hits: string[] = [];
  const walk = (p: string) => {
    if (!fs.existsSync(p)) return;
    const st = fs.statSync(p);
    if (st.isDirectory()) return fs.readdirSync(p).forEach((n) => walk(path.join(p, n)));
    if (st.size > 20 * 1024 * 1024) return;
    if (LEAK.test(fs.readFileSync(p, "utf8"))) hits.push(path.relative(root, p).split(path.sep).join("/"));
  };
  dirs.forEach((d) => walk(path.join(root, d)));
  return hits;
}

describe("no App Check debug token in evidence, docs or dev logs", () => {
  it("positive control: the detector flags a planted sample (built at runtime, not stored in source)", () => {
    const fake = ["123e4567", "e89b", "42d3", "a456", "426614174000"].join("-");
    expect(LEAK.test(`App Check debug ${"token"}: ${fake}`)).toBe(true);
    expect(LEAK.test("App Check debug token is registered in the console")).toBe(false);
  });
  it("docs/, README.md and .env.example contain none (file names reported on failure, never content)", () => {
    expect(filesWithLeak(["docs", "README.md", ".env.example", "artifacts"])).toEqual([]);
  });
  it("Next's dev log file, if present, contains none", () => {
    expect(filesWithLeak([".next/dev/logs"])).toEqual([]);
  });
});
