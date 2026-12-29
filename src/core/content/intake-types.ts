// @see doc/subsystems/content-and-cards.md
import { z } from "zod";
import { DifficultySchema } from "../contracts/common";

export const BAGU_DOMAINS = [
  "transformers",
  "inference",
  "systems",
  "training",
  "rag",
  "general",
] as const;

export const MAX_CRITERIA_LINES = 12;

export function splitCriteriaLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim())
    .filter((line) => line.length > 0);
}

export const QuickIntakeCardInputSchema = z
  .object({
    question: z.string().trim().min(3, "Question must be at least 3 characters").max(200),
    keyCriteria: z
      .string()
      .trim()
      .min(3, "Add at least one key scoring criterion")
      .max(6000),
    referenceNotes: z.string().trim().max(12000).optional().default(""),
    domain: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .regex(/^[a-z0-9][a-z0-9_-]*$/i, "Domain must be alphanumeric/kebab/snake case")
      .optional()
      .default("transformers"),
    difficulty: DifficultySchema.optional().default("medium"),
    timeBudgetMin: z.number().int().min(3).max(90).optional().default(15),
    slug: z.string().trim().optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(10).optional().default([]),
  })
  .strict()
  .superRefine((data, ctx) => {
    const lines = splitCriteriaLines(data.keyCriteria);
    if (lines.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["keyCriteria"],
        message: "Add at least one non-empty key criterion.",
      });
    } else if (lines.length > MAX_CRITERIA_LINES) {
      ctx.addIssue({
        code: "custom",
        path: ["keyCriteria"],
        message: `Key criteria has ${lines.length} items; maximum is ${MAX_CRITERIA_LINES}. Split into another card or combine points.`,
      });
    }
  });

export type QuickIntakeCardInput = z.infer<typeof QuickIntakeCardInputSchema>;

const SAFE_SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;

export function validateSafeSlug(
  raw: string,
): { ok: true; slug: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Slug cannot be empty." };
  }
  if (trimmed.length > 96) {
    return { ok: false, error: "Slug must be 96 characters or fewer." };
  }
  if (
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("..") ||
    trimmed.includes("\0") ||
    trimmed.includes("%")
  ) {
    return { ok: false, error: "Slug contains forbidden path characters." };
  }
  if (!SAFE_SLUG_RE.test(trimmed)) {
    return {
      ok: false,
      error: "Slug must be lowercase kebab-case (a-z, 0-9, hyphens only).",
    };
  }
  return { ok: true, slug: trimmed };
}
