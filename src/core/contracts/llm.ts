// @see doc/subsystems/examiner-and-assistant.md
import { z } from "zod";
import {
  AssessmentVerdictSchema,
  FsrsRatingSchema,
  HintTierSchema,
  LlmRoleSchema,
  PrivacyPolicySchema,
  SafeIdentifierSchema,
  SessionStageSchema,
  StrictnessSchema,
} from "./common";
import { InterviewFeedbackSchema } from "./session";
import { RubricCriterionSchema } from "./card";

export const RedactionFindingSchema = z.object({
  kind: z.enum(["api_key", "bearer_token", "env_secret", "local_path", "private_key"]),
  count: z.number().int().positive(),
});
export type RedactionFinding = z.infer<typeof RedactionFindingSchema>;

export const PayloadPreviewSchema = z.object({
  role: LlmRoleSchema,
  policyApplied: PrivacyPolicySchema,
  destination: z.string(),
  includedSections: z.array(z.string()),
  excludedSections: z.array(z.string()),
  redactions: z.array(RedactionFindingSchema),
  estimatedTokens: z.number().int().nonnegative(),
  sanitizedPayload: z.string(),
  blocked: z.boolean(),
  blockReason: z.string().nullable(),
});
export type PayloadPreview = z.infer<typeof PayloadPreviewSchema>;

export const ExaminerTurnRequestSchema = z.object({
  sessionId: z.string().min(1),
  stage: SessionStageSchema,
  strictness: StrictnessSchema,
  cardTitle: z.string(),
  promptMarkdown: z.string(),
  rubricSummary: z.array(RubricCriterionSchema).default([]),
  draftCode: z.string().optional(),
  draftAnswer: z.string().optional(),
  latestRunSummary: z.string().optional(),
  recentMessages: z
    .array(
      z.object({
        role: z.enum(["examiner", "user"]),
        content: z.string(),
      }),
    )
    .default([]),
  requestedHintTier: HintTierSchema.optional(),
  questionLocale: z.enum(["en", "zh"]).optional(),
  confirmedGapSummaries: z.array(z.string()).default([]),
  probeCountSoFar: z.number().int().nonnegative().default(0),
});
export type ExaminerTurnRequest = z.infer<typeof ExaminerTurnRequestSchema>;

export const ExaminerTurnResponseSchema = z.object({
  message: z.string().min(1),
  hintTier: HintTierSchema.nullable(),
  suggestedAction: z
    .enum(["continue", "ready_for_checklist", "ready_for_debrief"])
    .default("continue"),
  model: z.string(),
  promptVersion: z.string(),
  isFallback: z.boolean().default(false),
});
export type ExaminerTurnResponse = z.infer<typeof ExaminerTurnResponseSchema>;

export const EvaluatorRequestSchema = z.object({
  sessionId: z.string().min(1),
  cardId: SafeIdentifierSchema,
  rubricRevision: z.number().int().positive(),
  rubric: z.array(RubricCriterionSchema).min(1),
  promptMarkdown: z.string(),
  draftCode: z.string().optional(),
  draftAnswer: z.string().optional(),
  transcript: z
    .array(
      z.object({
        observationId: z.string(),
        role: z.enum(["examiner", "user"]),
        content: z.string(),
      }),
    )
    .default([]),
  assistanceTimeline: z
    .array(
      z.object({
        observationId: z.string(),
        eventType: z.string(),
        detail: z.string(),
      }),
    )
    .default([]),
  testResultSummary: z.string().optional(),
  validEvidenceIds: z.array(z.string()),
  solutionExposed: z.boolean().default(false),
});
export type EvaluatorRequest = z.infer<typeof EvaluatorRequestSchema>;

export const EvaluatorCriterionOutputSchema = z.object({
  criterion_id: SafeIdentifierSchema,
  skill_id: SafeIdentifierSchema,
  verdict: AssessmentVerdictSchema,
  evidence_ids: z.array(z.string()),
  assistance_used: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1).nullable().default(null),
  rationale: z.string().min(1),
});
export type EvaluatorCriterionOutput = z.infer<typeof EvaluatorCriterionOutputSchema>;

export const EvaluatorResponseSchema = z.object({
  assessments: z.array(EvaluatorCriterionOutputSchema),
  interview_feedback: InterviewFeedbackSchema,
  suggested_rating: FsrsRatingSchema.nullable(),
  suggested_rating_reason: z.string().nullable(),
  proposed_tasks: z
    .array(
      z.object({
        skill_id: SafeIdentifierSchema,
        task_key: SafeIdentifierSchema,
        title: z.string().min(1),
        prompt: z.string().min(1),
        success_condition: z.string().min(1),
      }),
    )
    .default([]),
  model: z.string(),
  prompt_version: z.string(),
});
export type EvaluatorResponse = z.infer<typeof EvaluatorResponseSchema>;
