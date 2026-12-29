// @see doc/subsystems/session-and-scheduling.md
import { z } from "zod";

export const CardTypeSchema = z.enum([
  "leetcode",
  "ai_coding",
  "syntax_drill",
  "bagu",
]);
export type CardType = z.infer<typeof CardTypeSchema>;

export const DifficultySchema = z.enum(["easy", "medium", "hard"]);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const CardSourceSchema = z.enum(["seed", "manual", "generated"]);
export type CardSource = z.infer<typeof CardSourceSchema>;

export const ApprovedComparatorIdSchema = z.enum([
  "exact_equal",
  "tensor_allclose",
  "softmax_properties",
  "attention_properties",
  "numeric_close",
  "unordered_equal",
]);
export type ApprovedComparatorId = z.infer<typeof ApprovedComparatorIdSchema>;

export const RunVerdictSchema = z.enum([
  "AC",
  "WA",
  "TLE",
  "RE",
  "SYNTAX_ERROR",
  "RUNNER_ERROR",
]);
export type RunVerdict = z.infer<typeof RunVerdictSchema>;

export const SessionStageSchema = z.enum([
  "CODING",
  "FOLLOW_UP",
  "PROMPT",
  "DRILL_DOWN",
  "CHECKLIST_DIFF",
  "GUIDED_REVIEW",
  "DEBRIEF",
  "PAUSED",
  "COMPLETED",
]);
export type SessionStage = z.infer<typeof SessionStageSchema>;

export const EndReasonSchema = z.enum([
  "ac",
  "submitted",
  "gave_up",
  "skipped",
  "timeout",
  "aborted",
]);
export type EndReason = z.infer<typeof EndReasonSchema>;

export const SessionModeSchema = z.enum(["learning", "practice"]);
export type SessionMode = z.infer<typeof SessionModeSchema>;

export const StrictnessSchema = z.enum(["gentle", "standard", "pressure"]);
export type Strictness = z.infer<typeof StrictnessSchema>;

export const AssistLevelSchema = z.enum(["L1", "L2", "L3"]);
export type AssistLevel = z.infer<typeof AssistLevelSchema>;

export const HintTierSchema = z.enum(["outline", "intuition", "key_api", "pseudocode"]);
export type HintTier = z.infer<typeof HintTierSchema>;

export const PrivacyPolicySchema = z.enum([
  "local_only",
  "cloud_minimal",
  "cloud_full",
]);
export type PrivacyPolicy = z.infer<typeof PrivacyPolicySchema>;

export const ObservationEventTypeSchema = z.enum([
  "code_run",
  "syntax_lookup",
  "hint_request",
  "assist_change",
  "solution_reveal",
  "code_snapshot",
  "answer_submit",
]);
export type ObservationEventType = z.infer<typeof ObservationEventTypeSchema>;

export const AssessmentVerdictSchema = z.enum([
  "pass",
  "partial",
  "fail",
  "unassessed",
]);
export type AssessmentVerdict = z.infer<typeof AssessmentVerdictSchema>;

export const EvaluatorTypeSchema = z.enum(["llm", "manual", "static"]);
export type EvaluatorType = z.infer<typeof EvaluatorTypeSchema>;

export const WeaknessStatusSchema = z.enum([
  "proposed",
  "confirmed",
  "improving",
  "resolved",
  "dismissed",
]);
export type WeaknessStatus = z.infer<typeof WeaknessStatusSchema>;

export const FsrsRatingSchema = z.enum(["again", "hard", "good", "easy"]);
export type FsrsRating = z.infer<typeof FsrsRatingSchema>;

export const FSRS_RATING_TO_NUMBER: Record<FsrsRating, 1 | 2 | 3 | 4> = {
  again: 1,
  hard: 2,
  good: 3,
  easy: 4,
};

export const NUMBER_TO_FSRS_RATING: Record<1 | 2 | 3 | 4, FsrsRating> = {
  1: "again",
  2: "hard",
  3: "good",
  4: "easy",
};

export const ReviewItemStatusSchema = z.enum([
  "active",
  "suspended",
  "retired",
]);
export type ReviewItemStatus = z.infer<typeof ReviewItemStatusSchema>;

export const ReviewItemTargetTypeSchema = z.enum(["card", "skill_task"]);
export type ReviewItemTargetType = z.infer<typeof ReviewItemTargetTypeSchema>;

export const LlmRoleSchema = z.enum(["examiner", "evaluator", "planner"]);
export type LlmRole = z.infer<typeof LlmRoleSchema>;

export const MessageRoleSchema = z.enum(["system", "examiner", "user"]);
export type MessageRole = z.infer<typeof MessageRoleSchema>;

export const FsrsCardStateSchema = z.enum([
  "new",
  "learning",
  "review",
  "relearning",
]);
export type FsrsCardState = z.infer<typeof FsrsCardStateSchema>;

export const IsoTimestampSchema = z.string().datetime({ offset: true }).or(z.string().min(1));
export type IsoTimestamp = z.infer<typeof IsoTimestampSchema>;

export const SafeIdentifierSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-z0-9][a-z0-9._-]*$/i, "Invalid identifier format");
