// @see doc/subsystems/content-and-cards.md
import { stringify as stringifyYaml } from "yaml";
import { z } from "zod";
import { DifficultySchema } from "../contracts/common";
import { sha256Hex } from "./hash";
import { parseCardMarkdown } from "./parser";

export const BAGU_DOMAINS = [
  "transformers",
  "inference",
  "systems",
  "training",
  "rag",
  "general",
] as const;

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
  .strict();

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

export function slugifyTitle(title: string): string {
  const normalized = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");

  const shortHash = sha256Hex(title.trim()).slice(0, 6);
  if (normalized.length >= 3) {
    return normalized;
  }
  if (normalized.length > 0) {
    return `bagu-${normalized}-${shortHash}`;
  }
  return `bagu-${shortHash}`;
}

export function splitCriteriaLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim())
    .filter((line) => line.length > 0)
    .slice(0, 12);
}

function toSafeIdentifierPart(raw: string, fallback: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  return cleaned.length > 0 ? cleaned : fallback;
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

  const domainId = toSafeIdentifierPart(input.domain, "general");
  const slugIdPart = toSafeIdentifierPart(slug, "custom");
  const cardId = `bagu.custom_${slugIdPart}`.slice(0, 120).replace(/_+$/, "");
  const primarySkillId = `custom.${domainId}.${slugIdPart}`.slice(0, 120).replace(/[._-]+$/, "");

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

  if (input.referenceNotes.trim().length > 0) {
    frontmatter.hints = [
      {
        tier: "intuition",
        content: input.referenceNotes.trim().slice(0, 500),
      },
    ];
  }

  const bodySections: string[] = [
    `# ${input.question}`,
    "",
    "### Key Concepts to Cover",
    ...criteriaLines.map((line) => `- ${line}`),
  ];

  if (input.referenceNotes.trim().length > 0) {
    bodySections.push("", "### Reference Notes", input.referenceNotes.trim());
  }

  const yamlBlock = stringifyYaml(frontmatter, { lineWidth: 100 }).trimEnd();
  const markdown = `---\n${yamlBlock}\n---\n\n${bodySections.join("\n")}\n`;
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
    const criteriaText = Array.isArray(check.data.keyCriteria)
      ? check.data.keyCriteria.map((c) => c.trim()).filter(Boolean).join("\n")
      : check.data.keyCriteria.trim();
    if (criteriaText.length < 3) continue;

    const normalizedDomain = (check.data.domain || "transformers")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "transformers";

    const validated = QuickIntakeCardInputSchema.safeParse({
      question: check.data.question,
      keyCriteria: criteriaText,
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
