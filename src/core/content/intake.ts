// @see doc/subsystems/content-and-cards.md
import { stringify as stringifyYaml } from "yaml";
import { z } from "zod";
import { DifficultySchema } from "../contracts/common";
import { sha256Hex } from "./hash";
import {
  MAX_CRITERIA_LINES,
  QuickIntakeCardInputSchema,
  splitCriteriaLines,
  validateSafeSlug,
  type QuickIntakeCardInput,
} from "./intake-types";
import { parseCardMarkdown } from "./parser";

export {
  BAGU_DOMAINS,
  MAX_CRITERIA_LINES,
  QuickIntakeCardInputSchema,
  splitCriteriaLines,
  validateSafeSlug,
  type QuickIntakeCardInput,
} from "./intake-types";

export function slugifyTitle(title: string): string {
  const normalized = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const shortHash = sha256Hex(title.trim()).slice(0, 6);
  if (normalized.length > 64) {
    const prefix = normalized.slice(0, 57).replace(/-+$/g, "");
    return `${prefix}-${shortHash}`;
  }
  if (normalized.length >= 3) {
    return normalized;
  }
  if (normalized.length > 0) {
    return `bagu-${normalized}-${shortHash}`;
  }
  return `bagu-${shortHash}`;
}

function toSafeIdentifierPart(raw: string, fallback: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned.length > 0 ? cleaned : fallback;
}

function deriveUniqueIdentifier(
  prefix: string,
  rawSource: string,
  fallback: string,
  maxLength = 120,
): string {
  const cleaned = toSafeIdentifierPart(rawSource, fallback);
  const full = `${prefix}${cleaned}`.replace(/[._-]+$/, "");
  if (full.length <= maxLength) {
    return full;
  }
  const digest = sha256Hex(rawSource).slice(0, 8);
  const suffix = `_${digest}`;
  const available = Math.max(1, maxLength - prefix.length - suffix.length);
  const head = cleaned.slice(0, available).replace(/_+$/g, "") || fallback;
  return `${prefix}${head}${suffix}`.slice(0, maxLength);
}

export interface BuiltBaguCard {
  slug: string;
  cardId: string;
  contentPath: string;
  markdown: string;
}

export function buildBaguCardMarkdown(
  rawInput: QuickIntakeCardInput,
  options?: { slugOverride?: string },
): { ok: true; card: BuiltBaguCard } | { ok: false; error: string } {
  const parsedInput = QuickIntakeCardInputSchema.safeParse(rawInput);
  if (!parsedInput.success) {
    const first = parsedInput.error.issues[0];
    return {
      ok: false,
      error: first ? `${first.path.join(".") || "input"}: ${first.message}` : "Invalid card input.",
    };
  }
  const input = parsedInput.data;

  const candidateSlug = options?.slugOverride ?? (input.slug ? input.slug : slugifyTitle(input.question));
  const slugCheck = validateSafeSlug(candidateSlug);
  if (!slugCheck.ok) {
    return slugCheck;
  }
  const slug = slugCheck.slug;

  const criteriaLines = splitCriteriaLines(input.keyCriteria);
  if (criteriaLines.length === 0) {
    return { ok: false, error: "Add at least one non-empty key criterion." };
  }
  if (criteriaLines.length > MAX_CRITERIA_LINES) {
    return {
      ok: false,
      error: `Key criteria has ${criteriaLines.length} items; maximum is ${MAX_CRITERIA_LINES}.`,
    };
  }

  const domainId = toSafeIdentifierPart(input.domain, "general").slice(0, 48);
  const cardId = deriveUniqueIdentifier("bagu.custom_", slug, "custom", 120);
  const primarySkillId = deriveUniqueIdentifier(`custom.${domainId}.`, slug, "custom", 120);

  const tags = Array.from(
    new Set([
      "quick-intake",
      domainId,
      ...input.tags.map((t) => t.toLowerCase().trim()).filter(Boolean),
    ]),
  ).slice(0, 10);

  const rubric = criteriaLines.map((line, index) => ({
    id: `criterion_${index + 1}`,
    skill_id: primarySkillId,
    required: index < Math.min(2, criteriaLines.length),
    title: line.slice(0, 180),
    criteria: [line],
  }));

  const followUpPrompts = [
    input.question,
    ...criteriaLines.slice(0, 2).map((c) => `Can you go deeper on: ${c}?`),
  ].slice(0, 4);

  const frontmatter: Record<string, unknown> = {
    card_id: cardId,
    slug,
    type: "bagu",
    title: input.question,
    domain: input.domain.toLowerCase(),
    difficulty: input.difficulty,
    tags,
    content_revision: 1,
    rubric_revision: 1,
    source: "manual",
    skill_ids: [primarySkillId],
    task_key: cardId,
    time_budget_min: input.timeBudgetMin,
    rubric,
    follow_up_prompts: followUpPrompts,
  };

  // Store reference notes in an on-demand hint rather than the opening practice prompt
  // so scoring points and reference answers stay unspoiled during free recall.
  if (input.referenceNotes.trim().length > 0) {
    frontmatter.hints = [
      {
        tier: "intuition",
        content: input.referenceNotes.trim(),
      },
    ];
  }

  const bodyMarkdown = `# ${input.question}\n`;
  const yamlBlock = stringifyYaml(frontmatter, { lineWidth: 100 }).trimEnd();
  const markdown = `---\n${yamlBlock}\n---\n\n${bodyMarkdown}`;
  const contentPath = `bagu/${slug}.md`;

  const validation = parseCardMarkdown(markdown, contentPath);
  if (!validation.ok) {
    const firstErr = validation.errors[0];
    return {
      ok: false,
      error: firstErr ? `${firstErr.code}: ${firstErr.message}` : "Generated card failed schema validation.",
    };
  }

  return {
    ok: true,
    card: { slug, cardId, contentPath, markdown },
  };
}

const ExtractedCandidateSchema = z.object({
  question: z.string().trim().min(3).max(200),
  keyCriteria: z.union([z.string(), z.array(z.string())]),
  referenceNotes: z.string().optional().default(""),
  domain: z.string().optional().default("transformers"),
  difficulty: DifficultySchema.optional().default("medium"),
  timeBudgetMin: z.number().int().min(3).max(90).optional().default(15),
  tags: z.array(z.string()).optional().default([]),
});

export function parseExtractedCandidatesJson(raw: string): QuickIntakeCardInput[] {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidateText = (fenced?.[1] ?? trimmed).trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(candidateText);
  } catch {
    return [];
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as Record<string, unknown>).cards)
      ? ((parsed as Record<string, unknown>).cards as unknown[])
      : [];

  const results: QuickIntakeCardInput[] = [];
  for (const item of list.slice(0, 10)) {
    const check = ExtractedCandidateSchema.safeParse(item);
    if (!check.success) continue;
    const criteriaLines = Array.isArray(check.data.keyCriteria)
      ? check.data.keyCriteria.map((c) => c.trim()).filter(Boolean)
      : splitCriteriaLines(check.data.keyCriteria);
    if (criteriaLines.length === 0) continue;

    const normalizedDomain =
      (check.data.domain || "transformers")
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "") || "transformers";

    const validated = QuickIntakeCardInputSchema.safeParse({
      question: check.data.question,
      keyCriteria: criteriaLines.join("\n"),
      referenceNotes: check.data.referenceNotes ?? "",
      domain: normalizedDomain,
      difficulty: check.data.difficulty ?? "medium",
      timeBudgetMin: check.data.timeBudgetMin ?? 15,
      tags: (check.data.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 10),
    });
    if (validated.success) {
      results.push(validated.data);
    }
  }

  return results;
}
