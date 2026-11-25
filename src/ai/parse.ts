import { type Proposal, ProposalSchema } from "@/domain/schema";

export type ParseResult =
  | { ok: true; proposal: Proposal }
  | {
      ok: false;
      code: "EMPTY" | "TOO_LARGE" | "NO_JSON" | "TRUNCATED" | "INVALID_JSON" | "SCHEMA_MISMATCH";
      message: string;
    };

const MAX_OUTPUT_CHARS = 100_000;

/** Turn raw model text into a validated Proposal, failing closed with a plain-language reason. */
export function parseModelOutput(raw: unknown): ParseResult {
  if (typeof raw !== "string" || raw.trim() === "") {
    return { ok: false, code: "EMPTY", message: "The AI returned no content." };
  }
  if (raw.length > MAX_OUTPUT_CHARS) {
    return { ok: false, code: "TOO_LARGE", message: "The AI response was unexpectedly large and was discarded." };
  }
  let body = raw.trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)\s*(?:```)?$/i.exec(body);
  if (fence) body = fence[1].trim();
  const start = body.indexOf("{");
  if (start < 0) return { ok: false, code: "NO_JSON", message: "The AI response did not contain structured data." };
  body = body.slice(start);

  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    const opens = (body.match(/[{[]/g) ?? []).length;
    const closes = (body.match(/[}\]]/g) ?? []).length;
    return opens > closes
      ? { ok: false, code: "TRUNCATED", message: "The AI response was cut off before it finished, so it was discarded." }
      : { ok: false, code: "INVALID_JSON", message: "The AI response was not valid structured data and was discarded." };
  }
  const parsed = ProposalSchema.safeParse(value);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      code: "SCHEMA_MISMATCH",
      message: `The AI response did not match the required format (${first.path.join(".") || "root"}: ${first.message}).`,
    };
  }
  return { ok: true, proposal: parsed.data };
}
