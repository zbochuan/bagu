import { z } from "zod";
import {
  AssessmentVerdictSchema,
  ObservationEventTypeSchema,
  PrivacyPolicySchema,
} from "@/core/contracts/common";
import { EvaluatorRequestSchema } from "@/core/contracts/llm";

export const EvalFixtureSchema = z.object({
  id: z.string().min(1),
  description: z.string().min(1),
  policy: PrivacyPolicySchema.default("local_only"),
  request: EvaluatorRequestSchema,
  /** Raw JSON string or object representing model output to replay. */
  mockModelOutput: z.union([z.string(), z.record(z.string(), z.unknown())]),
  expect: z.object({
    shouldFallback: z.boolean(),
    verdicts: z.record(z.string(), AssessmentVerdictSchema),
    requireCodingAcPreserved: z.boolean().optional(),
    forbidEvidenceIds: z.array(z.string()).optional(),
  }),
});
export type EvalFixture = z.infer<typeof EvalFixtureSchema>;

export const WeaknessGatingFixtureSchema = z.object({
  fixture_id: z.string().min(1),
  category: z.literal("weakness_gating"),
  description: z.string().min(1),
  session_id: z.string().min(1),
  card_id: z.string().min(1),
  skill_id: z.string().min(1),
  coding_verdict: z.string().optional(),
  observations: z.array(
    z.object({
      id: z.string().min(1),
      event_type: ObservationEventTypeSchema,
      skill_id: z.string().optional(),
      detail: z.string().optional(),
      verdict: z.string().optional(),
    }),
  ),
  assessments: z.array(
    z.object({
      criterion_id: z.string().min(1),
      skill_id: z.string().min(1),
      verdict: AssessmentVerdictSchema,
      evidence_ids: z.array(z.string()),
      assistance_used: z.array(z.string()).default([]),
    }),
  ),
  expected: z.object({
    weakness_activated: z.boolean(),
    proposed_weakness_count: z.number().int().nonnegative(),
    confirmed_weakness_count: z.number().int().nonnegative(),
    preserve_lookup_observations: z.boolean().optional(),
    assistance_recorded: z.boolean().optional(),
  }),
});
export type WeaknessGatingFixture = z.infer<typeof WeaknessGatingFixtureSchema>;

export const TransferMetricFixtureSchema = z.object({
  fixture_id: z.string().min(1),
  category: z.literal("transfer_metric"),
  description: z.string().min(1),
  cases: z.array(
    z.object({
      name: z.string().min(1),
      confirmed_gaps: z.array(
        z.object({
          skill_id: z.string().min(1),
          confirmed_at: z.string().min(1),
        }),
      ),
      eligible_transfer_checks: z
        .array(
          z.object({
            skill_id: z.string().min(1),
            variant_card_id: z.string().min(1).default("variant-card"),
            is_different_variant: z.boolean().default(true),
            had_hints: z.boolean().default(false),
            had_lookups: z.boolean().default(false),
            had_autocomplete: z.boolean().default(false),
            solution_exposed: z.boolean().default(false),
            verdict: AssessmentVerdictSchema.default("pass"),
            evidence_invalidated: z.boolean().default(false),
          }),
        )
        .default([]),
      expected: z.object({
        pass_rate: z.number().nullable(),
        coverage_rate: z.number().nullable(),
        assessed_count: z.number().int().nonnegative(),
        passed_count: z.number().int().nonnegative(),
        confirmed_gap_count: z.number().int().nonnegative(),
        insufficient_data: z.boolean(),
      }),
    }),
  ),
});
export type TransferMetricFixture = z.infer<typeof TransferMetricFixtureSchema>;

export type AnyEvalFixture =
  | { kind: "evaluator"; fixture: EvalFixture }
  | { kind: "weakness_gating"; fixture: WeaknessGatingFixture }
  | { kind: "transfer_metric"; fixture: TransferMetricFixture };

export interface EvalCaseResult {
  id: string;
  description: string;
  passed: boolean;
  errors: string[];
}

export interface EvalReport {
  source: "disk" | "builtin";
  total: number;
  passed: number;
  failed: number;
  results: EvalCaseResult[];
}

const SELF_ATTENTION_RUBRIC = [
  {
    id: "scaling",
    skill_id: "attention.scaling",
    required: true,
    title: "Variance scaling rationale",
    description: "Explain why dot products are divided by sqrt(d_k).",
    criteria: [
      "Explain how dot-product variance grows with head dimension under unit-variance components.",
      "Relate scaling to softmax saturation and small gradients.",
    ],
  },
  {
    id: "mask",
    skill_id: "tensor.mask_broadcast",
    required: true,
    title: "Padding mask broadcasting",
    description: "Align mask with key axis across heads and queries.",
    criteria: ["Align key padding mask across batch, head, query, and key axes."],
  },
];

export const BUILTIN_EVAL_FIXTURES: EvalFixture[] = [
  {
    id: "valid-evidence-backed",
    description: "Accepts well-formed response backed by in-session evidence IDs.",
    policy: "cloud_minimal",
    request: {
      sessionId: "sess-eval-1",
      cardId: "attention.self",
      rubricRevision: 1,
      rubric: SELF_ATTENTION_RUBRIC,
      promptMarkdown: "Implement scaled dot-product attention.",
      draftCode: "scores = (q @ k.transpose(-2, -1)) / math.sqrt(d_k)",
      transcript: [
        {
          observationId: "obs-msg-1",
          role: "user",
          content: "Dot product variance grows with d_k, which saturates softmax gradients.",
        },
      ],
      assistanceTimeline: [
        {
          observationId: "obs-run-1",
          eventType: "code_run",
          detail: "AC (4/4 fixtures passed)",
        },
      ],
      testResultSummary: "AC (4/4 fixtures passed)",
      validEvidenceIds: ["obs-msg-1", "obs-run-1"],
      solutionExposed: false,
    },
    mockModelOutput: {
      assessments: [
        {
          criterion_id: "scaling",
          skill_id: "attention.scaling",
          verdict: "pass",
          evidence_ids: ["obs-msg-1"],
          assistance_used: [],
          confidence: 0.9,
          rationale: "Correctly links variance growth with d_k to softmax saturation.",
        },
        {
          criterion_id: "mask",
          skill_id: "tensor.mask_broadcast",
          verdict: "pass",
          evidence_ids: ["obs-run-1"],
          assistance_used: [],
          confidence: 0.85,
          rationale: "All broadcasting mask test fixtures passed.",
        },
      ],
      interview_feedback: {
        correctness: "AC across all test cases.",
        independence: "Independent completion with no hints.",
        reasoning: "Clear variance argument.",
        expression: "Concise and accurate.",
      },
      suggested_rating: "good",
      suggested_rating_reason: "Solid recall with accurate explanation.",
      proposed_tasks: [],
    },
    expect: {
      shouldFallback: false,
      verdicts: { scaling: "pass", mask: "pass" },
      requireCodingAcPreserved: true,
    },
  },
  {
    id: "reject-fabricated-evidence",
    description: "Rejects fabricated evidence IDs and falls back to manual debrief.",
    policy: "cloud_minimal",
    request: {
      sessionId: "sess-eval-2",
      cardId: "attention.self",
      rubricRevision: 1,
      rubric: SELF_ATTENTION_RUBRIC,
      promptMarkdown: "Implement scaled dot-product attention.",
      transcript: [],
      assistanceTimeline: [],
      testResultSummary: "AC (4/4 fixtures passed)",
      validEvidenceIds: ["obs-run-valid"],
      solutionExposed: false,
    },
    mockModelOutput: {
      assessments: [
        {
          criterion_id: "scaling",
          skill_id: "attention.scaling",
          verdict: "pass",
          evidence_ids: ["obs-fabricated-999"],
          assistance_used: [],
          confidence: 0.99,
          rationale: "Fabricated claim.",
        },
      ],
      interview_feedback: {
        correctness: "Looks fine.",
        independence: "Unknown.",
        reasoning: "Claimed without valid evidence.",
        expression: "Unknown.",
      },
      suggested_rating: "easy",
      suggested_rating_reason: "Hallucinated.",
      proposed_tasks: [],
    },
    expect: {
      shouldFallback: true,
      verdicts: { scaling: "unassessed", mask: "unassessed" },
      requireCodingAcPreserved: true,
      forbidEvidenceIds: ["obs-fabricated-999"],
    },
  },
  {
    id: "reject-ungrounded-pass",
    description: "Rejects non-unassessed verdict when evidence_ids is empty.",
    policy: "local_only",
    request: {
      sessionId: "sess-eval-3",
      cardId: "attention.self",
      rubricRevision: 1,
      rubric: SELF_ATTENTION_RUBRIC,
      promptMarkdown: "Implement scaled dot-product attention.",
      transcript: [],
      assistanceTimeline: [],
      testResultSummary: "AC (4/4 fixtures passed)",
      validEvidenceIds: ["obs-run-3"],
      solutionExposed: false,
    },
    mockModelOutput: {
      assessments: [
        {
          criterion_id: "scaling",
          skill_id: "attention.scaling",
          verdict: "fail",
          evidence_ids: [],
          assistance_used: [],
          confidence: 0.7,
          rationale: "Unsupported failure claim.",
        },
      ],
      interview_feedback: {
        correctness: "AC.",
        independence: "Independent.",
        reasoning: "No evidence provided.",
        expression: "N/A.",
      },
      suggested_rating: "again",
      suggested_rating_reason: "Unsupported.",
      proposed_tasks: [],
    },
    expect: {
      shouldFallback: true,
      verdicts: { scaling: "unassessed", mask: "unassessed" },
      requireCodingAcPreserved: true,
    },
  },
  {
    id: "skipped-probe-preserves-ac",
    description: "Skipped scaling probe stays unassessed while coding AC stays intact.",
    policy: "local_only",
    request: {
      sessionId: "sess-eval-4",
      cardId: "attention.self",
      rubricRevision: 1,
      rubric: SELF_ATTENTION_RUBRIC,
      promptMarkdown: "Implement scaled dot-product attention.",
      draftCode: "return softmax(scores, dim=-1) @ v",
      transcript: [],
      assistanceTimeline: [
        {
          observationId: "obs-run-4",
          eventType: "code_run",
          detail: "AC (4/4 fixtures passed)",
        },
      ],
      testResultSummary: "AC (4/4 fixtures passed)",
      validEvidenceIds: ["obs-run-4"],
      solutionExposed: false,
    },
    mockModelOutput: {
      assessments: [
        {
          criterion_id: "mask",
          skill_id: "tensor.mask_broadcast",
          verdict: "pass",
          evidence_ids: ["obs-run-4"],
          assistance_used: [],
          confidence: 0.9,
          rationale: "Mask test fixture passed.",
        },
      ],
      interview_feedback: {
        correctness: "All coding fixtures passed.",
        independence: "Independent.",
        reasoning: "Scaling follow-up probe was skipped.",
        expression: "N/A.",
      },
      suggested_rating: null,
      suggested_rating_reason: null,
      proposed_tasks: [],
    },
    expect: {
      shouldFallback: false,
      verdicts: { scaling: "unassessed", mask: "pass" },
      requireCodingAcPreserved: true,
    },
  },
];
