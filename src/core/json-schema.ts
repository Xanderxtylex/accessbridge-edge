/**
 * Zod-free constants for the model contract, so the first screen's bundle does not pull in zod.
 * The zod schemas (src/core/schema.ts) validate the same shapes.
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
