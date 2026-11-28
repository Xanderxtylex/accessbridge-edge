import { describe, expect, it } from "vitest";
import type { AnalyseOptions, InferenceOrigin, InferenceProvider } from "@/ai/types";
import { InferenceError } from "@/ai/types";
import { chunkNotice, countOrigins, mergeRuns, overallOrigin } from "@/core/chunk";
import { recoveryFor, route } from "@/core/router";
import type { Proposal } from "@/core/schema";
import { CLEAN_NOTICE, GOOD_PROPOSAL } from "@/fixtures/notices";
import { analyseNotice, gapSummary, recheckGaps } from "@/workflow/analyse";

const opts = (): AnalyseOptions => ({ signal: new AbortController().signal, preference: "prefer_on_device" });

describe("ModalityRouter policy", () => {
  const base = { input: "text" as const, online: true, cloudConsent: false };
  it("auto + ready device + no consent: device only, notice stays on the device", () => {
    const r = route({ ...base, processing: "auto", device: "available" });
    expect(r).toMatchObject({ kind: "run", sdkMode: "only_on_device", chunked: true, disclosure: "stays_on_device" });
  });
  it("auto + ready device + consent: the SDK's PREFER_ON_DEVICE, disclosed as 'may use cloud'", () => {
    const r = route({ ...base, processing: "auto", device: "available", cloudConsent: true });
    expect(r).toMatchObject({ kind: "run", sdkMode: "prefer_on_device", disclosure: "may_use_cloud" });
  });
  it("auto + no device model + no consent: asks before sending anything", () => {
    for (const device of ["unavailable", "unsupported", null] as const)
      expect(route({ ...base, processing: "auto", device }).kind).toBe("confirm_cloud");
  });
  it("auto + no device model + consent: cloud, disclosed", () => {
    expect(route({ ...base, processing: "auto", device: "unsupported", cloudConsent: true })).toMatchObject({
      kind: "run",
      sdkMode: "only_in_cloud",
      disclosure: "sent_to_cloud",
    });
  });
  it("auto + offline + ready device: runs on the device automatically (F2)", () => {
    expect(route({ ...base, online: false, processing: "auto", device: "available", cloudConsent: true })).toMatchObject({
      kind: "run",
      sdkMode: "only_on_device",
    });
  });
  it("auto + offline + no device: blocked, nothing sent", () => {
    expect(route({ ...base, online: false, processing: "auto", device: "unsupported" }).kind).toBe("blocked");
  });
  it("cloud + offline + ready device: offers the device instead of a dead end (F2)", () => {
    expect(route({ ...base, online: false, processing: "cloud", device: "available" }).kind).toBe("offer_device");
    expect(route({ ...base, online: false, processing: "cloud", device: "unavailable" }).kind).toBe("blocked");
  });
  it("cloud online: cloud only with persistent disclosure", () => {
    expect(route({ ...base, processing: "cloud", device: "available" })).toMatchObject({ sdkMode: "only_in_cloud", disclosure: "sent_to_cloud" });
  });
  it("device only on an unsupported browser is honestly blocked", () => {
    expect(route({ ...base, processing: "device", device: "unsupported" })).toMatchObject({ kind: "blocked" });
    expect((route({ ...base, processing: "device", device: "unsupported" }) as { reason: string }).reason).toMatch(/^Not supported on this device/);
  });
  it("recovery: a cloud network failure offers a ready device; a device failure offers the cloud; nothing else", () => {
    expect(recoveryFor("OFFLINE", { sdkMode: "only_in_cloud", device: "available", online: false })?.kind).toBe("offer_device");
    expect(recoveryFor("NETWORK", { sdkMode: "only_in_cloud", device: "available", online: true })?.kind).toBe("offer_device");
    expect(recoveryFor("OFFLINE", { sdkMode: "only_in_cloud", device: "unsupported", online: false })).toBeNull();
    expect(recoveryFor("DEVICE_UNAVAILABLE", { sdkMode: "only_on_device", device: "available", online: true })?.kind).toBe("offer_cloud");
    expect(recoveryFor("DEVICE_UNAVAILABLE", { sdkMode: "only_on_device", device: "available", online: false })).toBeNull();
    expect(recoveryFor("QUOTA", { sdkMode: "only_in_cloud", device: "available", online: true })).toBeNull();
  });
});

describe("chunker", () => {
  it("splits on sentence boundaries, respects the cap, and maps offsets to the original text", () => {
    const chunks = chunkNotice(CLEAN_NOTICE, 300);
    expect(chunks.length).toBeGreaterThan(2);
    for (const c of chunks) {
      expect(CLEAN_NOTICE.slice(c.start, c.end)).toBe(c.text);
      expect(c.text.length <= 300 || !c.text.includes("\n")).toBe(true);
    }
    // every non-blank character of the notice is in exactly one chunk
    const covered = chunks.reduce((n, c) => n + c.text.replace(/\s/g, "").length, 0);
    expect(covered).toBe(CLEAN_NOTICE.replace(/\s/g, "").length);
  });
  it("a short notice is one chunk", () => {
    expect(chunkNotice("Pay the fee by 1 May 2026.", 600)).toHaveLength(1);
  });
});

/** Fake provider: answers each chunk with the GOOD_PROPOSAL tasks whose quote lies in that chunk. */
function fakeProvider(origin: InferenceOrigin, opts2: { failChunks?: number[]; dropTaskIds?: string[] } = {}): InferenceProvider & { calls: string[] } {
  const calls: string[] = [];
  return {
    id: "firebase-hybrid",
    calls,
    async analyse(text, o) {
      calls.push(text);
      if (opts2.failChunks?.includes(o.part?.index ?? 1)) throw new InferenceError("PROVIDER_ERROR", "device failed");
      const tasks = GOOD_PROPOSAL.tasks.filter((t) => text.includes(t.quote) && !opts2.dropTaskIds?.includes(t.id));
      const p: Proposal = { tasks, unknowns: [] };
      return { rawText: JSON.stringify(p), origin, latencyMs: 10 };
    },
  };
}

describe("chunked analysis, merge and gap re-check", () => {
  it("merges chunk results and verifies against the full notice with per-step origin", async () => {
    const r = await analyseNotice(CLEAN_NOTICE, fakeProvider("on_device"), opts(), 300);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.chunks.length).toBeGreaterThan(1);
    expect(r.plan.tasks).toHaveLength(7);
    expect(r.plan.tasks.every((t) => t.origin === "on_device")).toBe(true);
    expect(r.origin).toBe("on_device");
    expect(r.latencyMs).toBe(10 * r.chunks.length);
    // highlighted spans index the ORIGINAL notice
    for (const t of r.plan.tasks) expect(CLEAN_NOTICE.slice(t.evidence.span!.start, t.evidence.span!.end)).toBe(t.evidence.quote);
  });

  it("re-check sends ONLY gap chunks, merges, re-verifies and labels the run mixed with counts", async () => {
    const device = fakeProvider("on_device", { dropTaskIds: ["t2", "t6"] }); // leaves out the fee and the exemption
    const first = await analyseNotice(CLEAN_NOTICE, device, opts(), 300);
    if (!first.ok) throw new Error("expected ok");
    expect(first.plan.omissions.length).toBeGreaterThan(0);
    const summary = gapSummary(first);
    expect(summary.chunks).toBeGreaterThan(0);
    expect(summary.chunks).toBeLessThan(first.chunks.length);

    const cloud = fakeProvider("in_cloud");
    const second = await recheckGaps(first, cloud, opts());
    if (!second.ok) throw new Error("expected ok");
    expect(cloud.calls).toHaveLength(summary.chunks);
    expect(cloud.calls.join("").length).toBe(summary.characters);
    expect(second.plan.tasks.find((t) => t.evidence.quote.includes("₦25,000"))?.origin).toBe("in_cloud");
    expect(second.plan.tasks.find((t) => t.evidence.quote.startsWith("Every student must upload"))?.origin).toBe("on_device");
    expect(second.origin).toBe("mixed");
    expect(second.originCounts.on_device + second.originCounts.in_cloud).toBe(second.plan.tasks.filter((t) => t.evidence.status !== "unsupported").length);
    expect(second.plan.omissions).toHaveLength(0);
  });

  it("a failed chunk does not sink the others; it is a gap for the re-check", async () => {
    const r = await analyseNotice(CLEAN_NOTICE, fakeProvider("on_device", { failChunks: [1] }), opts(), 300);
    if (!r.ok) throw new Error("expected ok");
    expect(r.runs.filter((x) => x.error)).toHaveLength(1);
    expect(gapSummary(r).chunks).toBeGreaterThanOrEqual(1);
  });

  it("offline stops the run with an error instead of a silent partial plan", async () => {
    const offline: InferenceProvider = {
      id: "firebase-hybrid",
      async analyse() {
        throw new InferenceError("OFFLINE", "You appear to be offline.");
      },
    };
    const r = await analyseNotice(CLEAN_NOTICE, offline, opts(), 300);
    expect(r).toMatchObject({ ok: false, code: "OFFLINE" });
  });

  it("origin helpers", () => {
    expect(overallOrigin(countOrigins(["on_device", "on_device"]), "in_cloud")).toBe("on_device");
    expect(overallOrigin(countOrigins(["on_device", "in_cloud"]), "in_cloud")).toBe("mixed");
    expect(mergeRuns([]).proposal.tasks).toHaveLength(0);
  });
});

describe("media routing", async () => {
  const { routeMedia, basicModeApplies } = await import("@/core/router");
  const base = { processing: "auto" as const, device: "available" as const, deviceImageInput: true, online: true, cloudConsent: false };
  it("image: on-device model when it accepts images, else local OCR with an optional cloud offer", () => {
    expect(routeMedia({ ...base, media: "image" }).kind).toBe("device_model");
    expect(routeMedia({ ...base, media: "image", deviceImageInput: false })).toMatchObject({ kind: "local_ocr", cloudOffer: true });
    expect(routeMedia({ ...base, media: "image", device: "unsupported", online: false })).toMatchObject({ kind: "local_ocr", cloudOffer: false });
    expect(routeMedia({ ...base, media: "image", processing: "cloud" }).kind).toBe("cloud");
    expect(routeMedia({ ...base, media: "image", processing: "cloud", online: false }).kind).toBe("local_ocr");
  });
  it("audio: cloud only, always disclosed; offline -> queue; device-only -> honestly blocked", () => {
    expect(routeMedia({ ...base, media: "audio" }).kind).toBe("confirm_cloud");
    expect(routeMedia({ ...base, media: "audio", cloudConsent: true }).kind).toBe("cloud");
    expect(routeMedia({ ...base, media: "audio", online: false }).kind).toBe("queue");
    expect(routeMedia({ ...base, media: "audio", processing: "device" }).kind).toBe("blocked");
  });
  it("basic mode only without a usable device model, and only when the cloud is not an option", () => {
    expect(basicModeApplies({ device: "available", online: false, declinedCloud: false, processing: "auto" })).toBe(false);
    expect(basicModeApplies({ device: "unsupported", online: false, declinedCloud: false, processing: "auto" })).toBe(true);
    expect(basicModeApplies({ device: "unsupported", online: true, declinedCloud: true, processing: "auto" })).toBe(true);
    expect(basicModeApplies({ device: "unsupported", online: true, declinedCloud: false, processing: "auto" })).toBe(false);
  });
});
