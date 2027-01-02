// @see doc/subsystems/session-and-scheduling.md
import { z } from "zod";
import {
  AssessmentVerdictSchema,
  AssistLevelSchema,
  EndReasonSchema,
  EvaluatorTypeSchema,
  FsrsCardStateSchema,
  FsrsRatingSchema,
  HintTierSchema,
  MessageRoleSchema,
  ObservationEventTypeSchema,
  PrivacyPolicySchema,
  ReviewItemStatusSchema,
  ReviewItemTargetTypeSchema,
  SafeIdentifierSchema,
  SessionModeSchema,
  SessionStageSchema,
  StrictnessSchema,
  WeaknessStatusSchema,
} from "./common";

export const ReviewItemSchema = z.object({
  id: z.string().min(1),
  cardId: SafeIdentifierSchema,
  skillId: SafeIdentifierSchema.nullable(),
  taskKey: SafeIdentifierSchema,
  targetType: ReviewItemTargetTypeSchema,
  prompt: z.string().min(1),
  successCondition: z.string().min(1),
  compatibleSnapshotDigest: z.string().nullable(),
  status: ReviewItemStatusSchema,
  version: z.number().int().positive(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ReviewItem = z.infer<typeof ReviewItemSchema>;

export const FsrsStateRecordSchema = z.object({
  reviewItemId: z.string().min(1),
  state: FsrsCardStateSchema,
  due: z.string(),
  stability: z.number().nonnegative(),
  difficulty: z.number().nonnegative(),
  elapsedDays: z.number().nonnegative(),
  scheduledDays: z.number().nonnegative(),
  learningSteps: z.number().int().nonnegative().default(0),
  reps: z.number().int().nonnegative(),
  lapses: z.number().int().nonnegative(),
  lastReview: z.string().nullable(),
  schedulerVersion: z.string().min(1),
  schedulerConfigJson: z.string().default("{}"),
  version: z.number().int().positive(),
  updatedAt: z.string(),
});
export type FsrsStateRecord = z.infer<typeof FsrsStateRecordSchema>;

export const FsrsReviewLogRecordSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  reviewItemId: z.string().min(1),
  rating: FsrsRatingSchema,
  reviewedAt: z.string(),
  priorStateJson: z.string(),
  nextStateJson: z.string(),
  scheduledDays: z.number().nonnegative(),
  elapsedDays: z.number().nonnegative(),
  schedulerVersion: z.string().min(1),
  schedulerConfigJson: z.string().default("{}"),
});
export type FsrsReviewLogRecord = z.infer<typeof FsrsReviewLogRecordSchema>;

export const SessionRecordSchema = z.object({
  id: z.string().min(1),
  cardId: SafeIdentifierSchema,
  snapshotDigest: z.string().min(1),
  reviewItemId: z.string().nullable(),
  parentSessionId: z.string().nullable(),
  retryAfterReveal: z.boolean().optional(),
  // An erased assist change involved L1. Older backups may lack this fact.
  clearedL1: z.boolean().optional(),
  mode: SessionModeSchema,
  strictness: StrictnessSchema,
  assistLevel: AssistLevelSchema,
  stage: SessionStageSchema,
  pausedFromStage: SessionStageSchema.nullable(),
  endReason: EndReasonSchema.nullable(),
  version: z.number().int().positive(),
  draftCode: z.string().default(""),
  draftAnswer: z.string().default(""),
  solutionExposed: z.boolean().default(false),
  pendingOperationId: z.string().nullable(),
  elapsedSeconds: z.number().int().nonnegative().default(0),
  aiSuggestedRating: FsrsRatingSchema.nullable(),
  userFinalRating: FsrsRatingSchema.nullable(),
  debriefSummaryJson: z.string().nullable(),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
  updatedAt: z.string(),
});
export type SessionRecord = z.infer<typeof SessionRecordSchema>;

export const ObservationRecordSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  cardId: SafeIdentifierSchema,
  eventType: ObservationEventTypeSchema,
  payloadJson: z.string(),
  createdAt: z.string(),
  deletedAt: z.string().nullable(),
});
export type ObservationRecord = z.infer<typeof ObservationRecordSchema>;

export const ExaminerMessageRecordSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  stage: SessionStageSchema,
  role: MessageRoleSchema,
  content: z.string(),
  hintTier: HintTierSchema.nullable(),
  metaJson: z.string().default("{}"),
  createdAt: z.string(),
  deletedAt: z.string().nullable(),
});
export type ExaminerMessageRecord = z.infer<typeof ExaminerMessageRecordSchema>;

export const AssessmentRecordSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  cardId: SafeIdentifierSchema,
  rubricRevision: z.number().int().positive(),
  criterionId: SafeIdentifierSchema,
  skillId: SafeIdentifierSchema,
  verdict: AssessmentVerdictSchema,
  evidenceIds: z.array(z.string()),
  assistanceUsed: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1).nullable(),
  rationale: z.string(),
  evaluatorType: EvaluatorTypeSchema,
  evaluatorModel: z.string().nullable(),
  promptVersion: z.string().nullable(),
  required: z.boolean().default(true),
  evidenceInvalidated: z.boolean().default(false),
  createdAt: z.string(),
});
export type AssessmentRecord = z.infer<typeof AssessmentRecordSchema>;

export const WeaknessItemRecordSchema = z.object({
  id: z.string().min(1),
  skillId: SafeIdentifierSchema,
  taskKey: SafeIdentifierSchema.nullable(),
  title: z.string().min(1),
  description: z.string().default(""),
  status: WeaknessStatusSchema,
  evidenceCount: z.number().int().nonnegative(),
  distinctAttemptCount: z.number().int().nonnegative(),
  severityScore: z.number().nonnegative(),
  latestSessionId: z.string().nullable(),
  supportingAssessmentIds: z.array(z.string()).default([]),
  proposedReviewItemId: z.string().nullable(),
  firstSeenAt: z.string(),
  lastSeenAt: z.string(),
  updatedAt: z.string(),
});
export type WeaknessItemRecord = z.infer<typeof WeaknessItemRecordSchema>;

export const ProviderConfigSchema = z.object({
  providerId: z.string().min(1),
  displayName: z.string().min(1),
  kind: z.enum(["local_ollama", "openai_compatible", "chatgpt", "claude"]),
  baseUrl: z.string().url(),
  model: z.string().min(1),
  optedIn: z.boolean().default(false),
  optedInAt: z.string().nullable().default(null),
  tokenBudget: z.number().int().positive().default(6000),
});
export type ProviderConfig = z.infer<typeof ProviderConfigSchema>;

export const AppSettingsRecordSchema = z.object({
  privacyPolicy: PrivacyPolicySchema.default("local_only"),
  defaultMode: SessionModeSchema.default("practice"),
  defaultStrictness: StrictnessSchema.default("standard"),
  defaultAssistLevel: AssistLevelSchema.default("L2"),
  retentionDays: z.number().int().positive().max(3650).default(180),
  activeProviderId: z.string().nullable().default(null),
  providers: z.array(ProviderConfigSchema).default([]),
  vimEnabled: z.boolean().default(false),
  updatedAt: z.string(),
});
export type AppSettingsRecord = z.infer<typeof AppSettingsRecordSchema>;

export const SyncMetaRecordSchema = z.object({
  key: z.string().min(1),
  value: z.string(),
  updatedAt: z.string(),
});
export type SyncMetaRecord = z.infer<typeof SyncMetaRecordSchema>;

export const PersonalTakeawayRecordSchema = z.object({
  id: z.string().min(1),
  cardId: SafeIdentifierSchema,
  skillId: SafeIdentifierSchema.nullable(),
  sessionId: z.string().nullable(),
  note: z.string().trim().min(1).max(280),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type PersonalTakeawayRecord = z.infer<typeof PersonalTakeawayRecordSchema>;

export const InterviewFeedbackSchema = z.object({
  correctness: z.string(),
  independence: z.string(),
  reasoning: z.string(),
  expression: z.string(),
});
export type InterviewFeedback = z.infer<typeof InterviewFeedbackSchema>;

export const WeaknessEnrollmentSchema = z.object({
  skillId: SafeIdentifierSchema,
  title: z.string().min(1),
  prompt: z.string().min(1).optional(),
  successCondition: z.string().min(1).optional(),
  targetCardId: SafeIdentifierSchema.optional(),
});
export type WeaknessEnrollment = z.infer<typeof WeaknessEnrollmentSchema>;

export const WeaknessTransitionSchema = z.object({
  weaknessId: z.string().min(1),
  skillId: SafeIdentifierSchema,
  title: z.string().min(1),
  previousStatus: WeaknessStatusSchema.nullable(),
  nextStatus: WeaknessStatusSchema,
  reviewItemId: z.string().nullable(),
  targetCardId: SafeIdentifierSchema.nullable(),
  targetCardTitle: z.string().nullable(),
  targetCardType: z.enum(["ai_coding", "leetcode", "syntax_drill", "bagu"]).nullable(),
  enrolled: z.boolean().default(false),
});
export type WeaknessTransition = z.infer<typeof WeaknessTransitionSchema>;

export const DebriefSummarySchema = z.object({
  sessionId: z.string().min(1),
  cardId: SafeIdentifierSchema,
  rubricRevision: z.number().int().positive(),
  coverageComplete: z.boolean(),
  requiredUnassessedIds: z.array(z.string()),
  assessments: z.array(AssessmentRecordSchema),
  interviewFeedback: InterviewFeedbackSchema,
  suggestedRating: FsrsRatingSchema.nullable(),
  suggestedRatingReason: z.string().nullable(),
  proposedWeaknesses: z.array(
    z.object({
      skillId: SafeIdentifierSchema,
      taskKey: SafeIdentifierSchema,
      title: z.string(),
      prompt: z.string(),
      successCondition: z.string(),
    }),
  ),
  evaluatorType: EvaluatorTypeSchema,
  warnings: z.array(z.string()).default([]),
  weaknessTransitions: z.array(WeaknessTransitionSchema).optional(),
});
export type DebriefSummary = z.infer<typeof DebriefSummarySchema>;

export const CompletionRequestSchema = z.object({
  sessionId: z.string().min(1),
  expectedSessionVersion: z.number().int().positive(),
  expectedReviewItemVersion: z.number().int().positive().optional(),
  rating: FsrsRatingSchema.nullable(),
  endReason: EndReasonSchema.optional(),
  manualAssessments: z
    .array(
      z.object({
        criterionId: SafeIdentifierSchema,
        verdict: AssessmentVerdictSchema,
        rationale: z.string().default(""),
        evidenceIds: z.array(z.string()).default([]),
      }),
    )
    .optional(),
  enrollWeaknesses: z.array(WeaknessEnrollmentSchema).optional(),
});
export type CompletionRequest = z.infer<typeof CompletionRequestSchema>;

export const CompletionResultSchema = z.object({
  session: SessionRecordSchema,
  alreadyCompleted: z.boolean(),
  reviewLog: FsrsReviewLogRecordSchema.nullable(),
  fsrsState: FsrsStateRecordSchema.nullable(),
  assessmentsSaved: z.number().int().nonnegative(),
  weaknessTransitions: z.array(WeaknessTransitionSchema).default([]),
});
export type CompletionResult = z.infer<typeof CompletionResultSchema>;
