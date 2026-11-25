import { notFound } from "next/navigation";

// DEV PROBE: exists only under `npm run dev`. In production builds this route 404s and the
// probe component is never imported (the branch is removed at build time; scripts/scan-secrets.mjs checks).
export default async function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  const { HybridProbe } = await import("./HybridProbe");
  return <HybridProbe />;
}
