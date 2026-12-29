// @see doc/subsystems/content-and-cards.md
import { z } from "zod";
import {
  ApprovedComparatorIdSchema,
  CardSourceSchema,
  CardTypeSchema,
  DifficultySchema,
  HintTierSchema,
  SafeIdentifierSchema,
} from "./common";

export const NanInfPolicySchema = z.enum(["forbid", "match", "ignore"]);
export type NanInfPolicy = z.infer<typeof NanInfPolicySchema>;

export const ComparatorConfigSchema = z
  .object({
    atol: z.number().nonnegative().optional(),
    rtol: z.number().nonnegative().optional(),
    axis: z.number().int().optional(),
    dim: z.number().int().optional(),
    shape: z.array(z.number().int().nonnegative()).optional(),
    expected_shape: z.array(z.number().int().nonnegative()).optional(),
    dtype: z.string().min(1).optional(),
    expected_dtype: z.string().min(1).optional(),
    nan_inf_policy: NanInfPolicySchema.optional(),
    allow_nan: z.boolean().optional(),
    allow_inf: z.boolean().optional(),
    check_grad: z.boolean().optional(),
    causal: z.boolean().optional(),
    is_causal: z.boolean().optional(),
    mask_shape: z.array(z.number().int().nonnegative()).optional(),
    input_min: z.number().optional(),
    input_max: z.number().optional(),
    inner_unordered: z.boolean().optional(),
    unordered_depth: z.number().int().min(1).max(3).optional(),
    sum_to_one: z.boolean().optional(),
    axis_sum: z.number().optional(),
    finite_only: z.boolean().optional(),
    input_kwarg_name: z.string().min(1).optional(),
    mask: z.unknown().optional(),
    min_value: z.number().optional(),
    max_value: z.number().optional(),
    check_non_negative: z.boolean().optional(),
    check_reference: z.boolean().optional(),
    scale: z.number().positive().optional(),
  })
  .strict();
export type ComparatorConfig = z.infer<typeof ComparatorConfigSchema>;

export const InputBackendSchema = z.enum(["python", "numpy", "torch"]);
export type InputBackend = z.infer<typeof InputBackendSchema>;

export const TensorInputSpecSchema = z.object({
  __bagu_tensor__: z.literal(true),
  shape: z.array(z.number().int().nonnegative()).optional(),
  dtype: z.string().min(1).default("float32"),
  backend: z.enum(["numpy", "torch"]).optional(),
  generator: z
    .enum([
      "randn",
      "rand",
      "uniform",
      "randint",
      "zeros",
      "ones",
      "full",
      "arange",
      "causal_mask",
    ])
    .optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  low: z.number().optional(),
  high: z.number().optional(),
  value: z.number().optional(),
  values: z.unknown().optional(),
});
export type TensorInputSpec = z.infer<typeof TensorInputSpecSchema>;

export const CardFixtureSchema = z
  .object({
    id: z.string().min(1).max(128),
    name: z.string().min(1).max(200),
    description: z.string().optional(),
    seed: z.number().int().nullable().optional(),
    args: z.array(z.unknown()).default([]),
    kwargs: z.record(z.string(), z.unknown()).default({}),
    expected: z.unknown().optional(),
    comparator_id: ApprovedComparatorIdSchema,
    comparator_config: ComparatorConfigSchema.default({}),
    requires_torch: z.boolean().default(false),
    input_backend: InputBackendSchema.optional(),
    is_hidden: z.boolean().default(false),
  })
  .strict();
export type CardFixture = z.infer<typeof CardFixtureSchema>;

export const RubricCriterionSchema = z
  .object({
    id: SafeIdentifierSchema,
    skill_id: SafeIdentifierSchema,
    required: z.boolean().default(true),
    title: z.string().min(1).max(200),
    description: z.string().default(""),
    criteria: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type RubricCriterion = z.infer<typeof RubricCriterionSchema>;

export const StaticHintSchema = z
  .object({
    tier: HintTierSchema,
    content: z.string().min(1),
  })
  .strict();
export type StaticHint = z.infer<typeof StaticHintSchema>;

export const PitfallComparisonSchema = z
  .object({
    pitfall: z.string().min(1),
    better: z.string().min(1),
  })
  .strict();
export type PitfallComparison = z.infer<typeof PitfallComparisonSchema>;

export const SpokenScriptSchema = z
  .object({
    conclusion: z.string().min(1),
    mechanism: z.string().min(1),
    tradeoffs: z.string().min(1),
  })
  .strict();
export type SpokenScript = z.infer<typeof SpokenScriptSchema>;

export const BaguReferenceAnswerSchema = z
  .object({
    intuition: z.string().min(1),
    diagram: z.string().min(1).optional(),
    diagram_format: z.enum(["ascii", "mermaid"]).default("ascii"),
    spoken_script: SpokenScriptSchema,
    pitfalls: z.array(PitfallComparisonSchema).default([]),
  })
  .strict();
export type BaguReferenceAnswer = z.infer<typeof BaguReferenceAnswerSchema>;

export const CardFrontmatterSchema = z
  .object({
    card_id: SafeIdentifierSchema,
    slug: z
      .string()
      .min(1)
      .max(128)
      .regex(/^[a-z0-9][a-z0-9-]*$/, "Slug must be lowercase kebab-case"),
    type: CardTypeSchema,
    title: z.string().min(1).max(200),
    domain: z.string().min(1).max(64),
    difficulty: DifficultySchema,
    tags: z.array(z.string().min(1)).default([]),
    content_revision: z.number().int().positive(),
    rubric_revision: z.number().int().positive(),
    source: CardSourceSchema.default("seed"),
    skill_ids: z.array(SafeIdentifierSchema).min(1),
    task_key: SafeIdentifierSchema,
    entrypoint: z
      .string()
      .regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/)
      .optional(),
    starter_code: z.string().default(""),
    solution_code: z.string().default(""),
    time_budget_min: z.number().int().positive().max(180).default(15),
    fixtures: z.array(CardFixtureSchema).default([]),
    rubric: z.array(RubricCriterionSchema).default([]),
    follow_up_prompts: z.array(z.string().min(1)).default([]),
    cheatsheet_refs: z.array(z.string().min(1)).default([]),
    hints: z.array(StaticHintSchema).default([]),
    referenced_assets: z.array(z.string().min(1)).default([]),
    reference_answer: BaguReferenceAnswerSchema.optional(),
  })
  .strict();
export type CardFrontmatter = z.infer<typeof CardFrontmatterSchema>;

export const ParsedCardSchema = z.object({
  frontmatter: CardFrontmatterSchema,
  bodyMarkdown: z.string(),
  contentPath: z.string().min(1),
  contentHash: z.string().min(1),
  rubricHash: z.string().min(1),
  fixturesHash: z.string().min(1),
  snapshotDigest: z.string().min(1),
  assetHashes: z.record(z.string(), z.string()).default({}),
});
export type ParsedCard = z.infer<typeof ParsedCardSchema>;

export const SkillRecordSchema = z.object({
  id: SafeIdentifierSchema,
  name: z.string().min(1).max(160),
  domain: z.string().min(1).max(64),
  description: z.string().default(""),
  createdAt: z.string(),
});
export type SkillRecord = z.infer<typeof SkillRecordSchema>;

export const CardRecordSchema = z.object({
  id: SafeIdentifierSchema,
  slug: z.string().min(1),
  type: CardTypeSchema,
  title: z.string().min(1),
  domain: z.string().min(1),
  difficulty: DifficultySchema,
  tags: z.array(z.string()),
  source: CardSourceSchema,
  taskKey: SafeIdentifierSchema,
  contentPath: z.string().min(1),
  contentRevision: z.number().int().positive(),
  rubricRevision: z.number().int().positive(),
  contentHash: z.string().min(1),
  rubricHash: z.string().min(1),
  fixturesHash: z.string().min(1),
  activeSnapshotDigest: z.string().min(1),
  timeBudgetMin: z.number().int().positive(),
  skillIds: z.array(SafeIdentifierSchema),
  cheatsheetRefs: z.array(z.string()),
  archivedAt: z.string().nullable(),
  compatibilityFlag: z.boolean().default(false),
  updatedAt: z.string(),
});
export type CardRecord = z.infer<typeof CardRecordSchema>;

export const CardSnapshotPayloadSchema = z.object({
  card_id: SafeIdentifierSchema,
  content_revision: z.number().int().positive(),
  rubric_revision: z.number().int().positive(),
  type: CardTypeSchema,
  title: z.string(),
  domain: z.string(),
  difficulty: DifficultySchema,
  task_key: SafeIdentifierSchema,
  skill_ids: z.array(SafeIdentifierSchema),
  entrypoint: z.string().optional(),
  prompt_markdown: z.string(),
  starter_code: z.string(),
  solution_code: z.string(),
  fixtures: z.array(CardFixtureSchema),
  rubric: z.array(RubricCriterionSchema),
  follow_up_prompts: z.array(z.string()),
  cheatsheet_refs: z.array(z.string()),
  hints: z.array(StaticHintSchema),
  time_budget_min: z.number().int().positive(),
  reference_answer: BaguReferenceAnswerSchema.optional(),
});
export type CardSnapshotPayload = z.infer<typeof CardSnapshotPayloadSchema>;

export const CardSnapshotRecordSchema = z.object({
  digest: z.string().min(1),
  cardId: SafeIdentifierSchema,
  contentRevision: z.number().int().positive(),
  rubricRevision: z.number().int().positive(),
  contentHash: z.string().min(1),
  rubricHash: z.string().min(1),
  fixturesHash: z.string().min(1),
  payload: CardSnapshotPayloadSchema,
  createdAt: z.string(),
});
export type CardSnapshotRecord = z.infer<typeof CardSnapshotRecordSchema>;

export const CheatsheetSchema = z.object({
  id: SafeIdentifierSchema,
  title: z.string().min(1),
  domain: z.string().min(1),
  tags: z.array(z.string()).default([]),
  contentPath: z.string().min(1),
  bodyMarkdown: z.string(),
  contentHash: z.string().min(1),
});
export type Cheatsheet = z.infer<typeof CheatsheetSchema>;

export const SyncErrorItemSchema = z.object({
  path: z.string(),
  cardId: z.string().optional(),
  code: z.enum([
    "PARSE_ERROR",
    "VALIDATION_ERROR",
    "DUPLICATE_ID",
    "PATH_TRAVERSAL",
    "INVALID_REFERENCE",
    "EXECUTABLE_FIXTURE",
    "REVISION_CONFLICT",
    "EMPTY_LIBRARY_CONFIRM_REQUIRED",
    "CONCURRENT_CHANGE",
  ]),
  message: z.string(),
});
export type SyncErrorItem = z.infer<typeof SyncErrorItemSchema>;

export const SyncReportSchema = z.object({
  ok: z.boolean(),
  added: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
  moved: z.number().int().nonnegative(),
  archived: z.number().int().nonnegative(),
  restored: z.number().int().nonnegative(),
  unchanged: z.number().int().nonnegative(),
  compatibilityFlagged: z.number().int().nonnegative(),
  errors: z.array(SyncErrorItemSchema),
  syncedAt: z.string(),
  manifestHash: z.string().optional(),
});
export type SyncReport = z.infer<typeof SyncReportSchema>;
