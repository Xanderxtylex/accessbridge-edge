import { z } from "zod";
import type { Origin } from "./origin";

/**
 * PROPOSAL — what an AI model may return. It is untrusted input.
 * Deliberately contains no field that asserts verification.
 */
export const TASK_KINDS = [
  "action",
  "document",
  "payment",
  "deadline",
  "condition",
  "exemption",
  "information",
] as const;

const claimText = z.object({ text: z.string().trim().min(1).max(80) });

export const ProposedTaskSchema = z.object({
  id: z.string().trim().min(1).max(40),
  order: z.number().int().min(1).max(500),
  action: z.string().trim().min(3).max(400),
  kind: z.enum(TASK_KINDS),
  mandatory: z.boolean(),
  /** Does the cited quote state a date for this step? */
  deadline: z.enum(["stated", "not_stated", "not_applicable"]),
  dates: z.array(claimText).max(6).default([]),
  amounts: z.array(claimText).max(6).default([]),
  condition: z.string().trim().max(300).nullish(),
  /** Verbatim text copied from the notice that supports this step. */
  quote: z.string().trim().min(1).max(800),
  explanation: z.string().trim().max(500).default(""),
});

export const ProposalSchema = z.object({
  tasks: z.array(ProposedTaskSchema).max(40),
  unknowns: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
});

export type ProposedTask = z.infer<typeof ProposedTaskSchema>;
export type Proposal = z.infer<typeof ProposalSchema>;

/** JSON Schema handed to the model (cloud: responseJsonSchema, device: responseConstraint). */
export const PROPOSAL_JSON_SCHEMA = {
  type: "object",
  properties: {
    tasks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          order: { type: "integer" },
          action: { type: "string" },
          kind: { type: "string", enum: [...TASK_KINDS] },
          mandatory: { type: "boolean" },
          deadline: { type: "string", enum: ["stated", "not_stated", "not_applicable"] },
          dates: { type: "array", items: { type: "object", properties: { text: { type: "string" } }, required: ["text"] } },
          amounts: { type: "array", items: { type: "object", properties: { text: { type: "string" } }, required: ["text"] } },
          condition: { type: "string" },
          quote: { type: "string" },
          explanation: { type: "string" },
        },
        required: ["id", "order", "action", "kind", "mandatory", "deadline", "dates", "amounts", "quote", "explanation"],
      },
    },
    unknowns: { type: "array", items: { type: "string" } },
  },
  required: ["tasks", "unknowns"],
} as const;

/* ------------------------------------------------------------------ */
/* VERIFIED PLAN — produced only by src/core/verify.ts               */
/* ------------------------------------------------------------------ */

/**
 * supported   — quote found in the notice AND every date/amount/link the step states appears in that quote.
 * needs_review— quote found, but a check raised a warning (conflict, wording mismatch, claim outside quote).
 * unsupported — quote not found, or the step asserts a value that is not in the notice.
 */
export type EvidenceStatus = "supported" | "needs_review" | "unsupported";

export type IssueCode =
  | "QUOTE_NOT_FOUND"
  | "QUOTE_TOO_SHORT"
  | "DATE_NOT_IN_NOTICE"
  | "DATE_NOT_IN_QUOTE"
  | "DATE_UNPARSEABLE"
  | "DATE_AMBIGUOUS"
  | "AMOUNT_NOT_IN_NOTICE"
  | "AMOUNT_NOT_IN_QUOTE"
  | "AMOUNT_UNPARSEABLE"
  | "PROSE_VALUE_NOT_IN_NOTICE"
  | "PROSE_VALUE_NOT_IN_QUOTE"
  | "LINK_NOT_IN_NOTICE"
  | "DEADLINE_CLAIM_MISMATCH"
  | "DEADLINE_NOT_STATED"
  | "MANDATORY_MISMATCH"
  | "CONFLICT"
  | "FROM_INSTRUCTION_LIKE_TEXT"
  | "DUPLICATE_ID"
  | "QUOTE_MAY_NOT_SUPPORT"
  | "CONDITION_DROPPED"
  | "NEGATION_MISMATCH"
  | "DATE_FORMAT_INFERRED"
  | "DATE_RELATIVE"
  | "RELATIVE_TO_EVENT";

export interface Issue {
  code: IssueCode;
  /** "info" notes (e.g. how a date format was inferred) do not change the status. */
  severity: "error" | "warning" | "info";
  message: string;
}

/**
 * Trust tiers, kept separate on purpose:
 *  (a) sourceLocated  - the cited quote was found in the notice. Proves PRESENCE of the text only.
 *  (b) consistency    - dates/amounts/links stated by the step match the cited quote (machine-checked).
 *  (c) user confirmation - never set here; only the user can confirm a step.
 */
export type ConsistencyTier = "consistent" | "inconsistent" | "nothing_to_check" | "not_checked";

/** Lexical check that the quote is about this step (src/core/support.ts). Part of tier (a). */
export type QuoteSupportTier = "matches" | "weak" | "not_judged" | "not_checked";

export interface VerifiedTask {
  id: string;
  order: number;
  action: string;
  kind: ProposedTask["kind"];
  mandatory: boolean;
  condition: string | null;
  explanation: string;
  dates: string[];
  amounts: string[];
  /** Where this step was produced, set by the workflow from the runtime result (never from model output). */
  origin: Origin | null;
  /** Which model produced it (cloud model id, or the on-device model label), from the runtime. Never from model output. */
  model: string | null;
  tiers: { sourceLocated: boolean; quoteSupport: QuoteSupportTier; consistency: ConsistencyTier; valuesChecked: number };
  evidence: {
    status: EvidenceStatus;
    quote: string;
    /** Span in the ORIGINAL notice string, or null when not found. */
    span: { start: number; end: number } | null;
    issues: Issue[];
  };
}

export interface Conflict {
  topic: "registration" | "payment" | "submission" | "clearance" | "other";
  kind: "date" | "amount";
  values: string[];
  spans: { start: number; end: number }[];
  message: string;
}

export interface Omission {
  kind: "fee" | "exemption" | "mandatory" | "deadline";
  sentence: string;
  span: { start: number; end: number };
  message: string;
}

export interface FollowUp {
  source: "verifier" | "model";
  question: string;
}

export interface InjectionFinding {
  sentence: string;
  span: { start: number; end: number };
  pattern: string;
}

export type PlanStatus = "checked" | "needs_review" | "rejected";

export interface VerifiedPlan {
  status: PlanStatus;
  /** Plain-language statement of what was and was not checked. */
  statusReason: string;
  tasks: VerifiedTask[];
  followUps: FollowUp[];
  /** AI-raised questions that do not appear to bear on completing any step (shown separately, collapsed). */
  otherQuestions: FollowUp[];
  conflicts: Conflict[];
  omissions: Omission[];
  injection: InjectionFinding[];
  counts: { supported: number; needs_review: number; unsupported: number };
  policyVersion: string;
}

export const POLICY_VERSION = "verify-1.4.0";
