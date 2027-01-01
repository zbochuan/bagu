import type {
  AssessmentRecord,
  AssessmentVerdict,
  DebriefSummary,
  EvaluatorCriterionOutput,
  EvaluatorType,
  FsrsRating,
  InterviewFeedback,
  RubricCriterion,
} from "../contracts";
import {
  analyzeExpressionStructure,
  formatExpressionFeedback,
} from "./expression";

export interface ValidatedRubricResult {
  valid: boolean;
  assessments: AssessmentRecord[];
  requiredUnassessedIds: string[];
  coverageComplete: boolean;
  warnings: string[];
  rejectedReasons: string[];
}

export interface ValidateAssessmentsInput {
  sessionId: string;
  cardId: string;
  rubricRevision: number;
  rubric: readonly RubricCriterion[];
  outputs: readonly EvaluatorCriterionOutput[];
  validEvidenceIds: ReadonlySet<string>;
  evaluatorType: EvaluatorType;
  evaluatorModel: string | null;
  promptVersion: string | null;
  createdAt: string;
  nextId: (prefix: string) => string;
}

/**
 * ADR-0007 §2: Strictly validates evaluator outputs against the frozen rubric
 * and session-local evidence IDs. Any missing, fabricated, or out-of-session
 * evidence_id for a non-unassessed verdict rejects the claim.
 */
export function validateAssessmentsAgainstRubric(
  input: ValidateAssessmentsInput,
): ValidatedRubricResult {
  const rubricById = new Map(input.rubric.map((c) => [c.id, c]));
  const seenCriteria = new Set<string>();
  const assessments: AssessmentRecord[] = [];
  const warnings: string[] = [];
  const rejectedReasons: string[] = [];

  for (const out of input.outputs) {
    const criterion = rubricById.get(out.criterion_id);
    if (!criterion) {
      rejectedReasons.push(`Unknown criterion_id "${out.criterion_id}" not in frozen rubric.`);
      continue;
    }
    if (seenCriteria.has(criterion.id)) {
      warnings.push(`Duplicate criterion output "${criterion.id}" ignored.`);
      continue;
    }
    seenCriteria.add(criterion.id);

    const invalidIds = out.evidence_ids.filter((id) => !input.validEvidenceIds.has(id));
    if (invalidIds.length > 0) {
      rejectedReasons.push(
        `Criterion "${criterion.id}" cites invalid or out-of-session evidence_ids: ${invalidIds.join(", ")}.`,
      );
      continue;
    }

    if (out.verdict !== "unassessed" && out.evidence_ids.length === 0) {
      rejectedReasons.push(
        `Criterion "${criterion.id}" has verdict "${out.verdict}" with zero evidence_ids.`,
      );
      continue;
    }

    assessments.push({
      id: input.nextId("asmt"),
      sessionId: input.sessionId,
      cardId: input.cardId,
      rubricRevision: input.rubricRevision,
      criterionId: criterion.id,
      skillId: criterion.skill_id,
      verdict: out.verdict,
      evidenceIds: [...new Set(out.evidence_ids)],
      assistanceUsed: [...out.assistance_used],
      confidence: out.confidence ?? null,
      rationale: out.rationale,
      evaluatorType: input.evaluatorType,
      evaluatorModel: input.evaluatorModel,
      promptVersion: input.promptVersion,
      required: criterion.required,
      evidenceInvalidated: false,
      createdAt: input.createdAt,
    });
  }

  // Ensure every rubric criterion is represented; missing criteria become unassessed
  for (const criterion of input.rubric) {
    if (!seenCriteria.has(criterion.id)) {
      assessments.push({
        id: input.nextId("asmt"),
        sessionId: input.sessionId,
        cardId: input.cardId,
        rubricRevision: input.rubricRevision,
        criterionId: criterion.id,
        skillId: criterion.skill_id,
        verdict: "unassessed",
        evidenceIds: [],
        assistanceUsed: [],
        confidence: null,
        rationale: "Not assessed in this session.",
        evaluatorType: input.evaluatorType,
        evaluatorModel: input.evaluatorModel,
        promptVersion: input.promptVersion,
        required: criterion.required,
        evidenceInvalidated: false,
        createdAt: input.createdAt,
      });
    }
  }

  const requiredUnassessedIds = assessments
    .filter((a) => a.required && a.verdict === "unassessed")
    .map((a) => a.criterionId);

  const coverageComplete = requiredUnassessedIds.length === 0;
  if (!coverageComplete) {
    warnings.push(
      `Incomplete rubric coverage: required criteria unassessed (${requiredUnassessedIds.join(", ")}).`,
    );
  }

  return {
    valid: rejectedReasons.length === 0,
    assessments,
    requiredUnassessedIds,
    coverageComplete,
    warnings,
    rejectedReasons,
  };
}

export interface ManualAssessmentInput {
  criterionId: string;
  verdict: AssessmentVerdict;
  rationale?: string;
  evidenceIds?: string[];
}

export interface BuildStaticDebriefInput {
  sessionId: string;
  cardId: string;
  rubricRevision: number;
  rubric: readonly RubricCriterion[];
  manualAssessments?: readonly ManualAssessmentInput[];
  validEvidenceIds: ReadonlySet<string>;
  assistanceUsed: readonly string[];
  latestRunVerdict: string | null;
  solutionExposed: boolean;
  mode: "learning" | "practice";
  hasTargetReviewItem: boolean;
  userAnswers?: readonly string[];
  warnings?: readonly string[];
  createdAt: string;
  nextId: (prefix: string) => string;
}

/**
 * Offline / static-rubric debrief builder (ADR-0005 §4, ADR-0007 §2).
 * Works cleanly with zero LLM availability.
 */
export function buildStaticRubricDebrief(
  input: BuildStaticDebriefInput,
): DebriefSummary {
  const manualById = new Map(
    (input.manualAssessments ?? []).map((m) => [m.criterionId, m]),
  );

  const assessments: AssessmentRecord[] = input.rubric.map((criterion) => {
    const manual = manualById.get(criterion.id);
    const filteredEvidence = (manual?.evidenceIds ?? []).filter((id) =>
      input.validEvidenceIds.has(id),
    );
    const verdict: AssessmentVerdict = manual?.verdict ?? "unassessed";
    const rationale =
      manual?.rationale?.trim() ||
      (verdict === "unassessed"
        ? "Pending manual verification against static rubric."
        : `Manually marked as ${verdict} against static rubric.`);

    return {
      id: input.nextId("asmt"),
      sessionId: input.sessionId,
      cardId: input.cardId,
      rubricRevision: input.rubricRevision,
      criterionId: criterion.id,
      skillId: criterion.skill_id,
      verdict,
      evidenceIds: filteredEvidence,
      assistanceUsed: [...input.assistanceUsed],
      confidence: manual ? 1 : null,
      rationale,
      evaluatorType: manual ? "manual" : "static",
      evaluatorModel: null,
      promptVersion: null,
      required: criterion.required,
      evidenceInvalidated: false,
      createdAt: input.createdAt,
    };
  });

  const requiredUnassessedIds = assessments
    .filter((a) => a.required && a.verdict === "unassessed")
    .map((a) => a.criterionId);

  const coverageComplete = requiredUnassessedIds.length === 0;
  const warnings = [...(input.warnings ?? [])];
  if (!coverageComplete) {
    warnings.push(
      `Incomplete rubric coverage: required criteria unassessed (${requiredUnassessedIds.join(", ")}).`,
    );
  }

  const expressionAnalysis = analyzeExpressionStructure(input.userAnswers ?? []);
  const interviewFeedback: InterviewFeedback = {
    correctness: input.latestRunVerdict
      ? `Latest runner verdict: ${input.latestRunVerdict}.`
      : "No automated test run recorded; verify manually against the rubric.",
    independence: input.solutionExposed
      ? "Solution was revealed during this attempt."
      : input.assistanceUsed.length > 0
        ? `Assistance used: ${input.assistanceUsed.join(", ")}.`
        : "No hints or solution reveals recorded.",
    reasoning: coverageComplete
      ? "All required rubric criteria have been reviewed."
      : `Static rubric debrief ready; ${requiredUnassessedIds.length} required criterion(s) remain unassessed.`,
    expression:
      expressionAnalysis.evaluatedTurns > 0
        ? formatExpressionFeedback(expressionAnalysis)
        : "Manual/static debrief — review clarity against rubric points.",
  };

  const suggested = deriveConservativeSuggestedRating({
    mode: input.mode,
    hasTargetReviewItem: input.hasTargetReviewItem,
    solutionExposed: input.solutionExposed,
    assistanceUsed: input.assistanceUsed,
    latestRunVerdict: input.latestRunVerdict,
    assessments,
  });

  return {
    sessionId: input.sessionId,
    cardId: input.cardId,
    rubricRevision: input.rubricRevision,
    coverageComplete,
    requiredUnassessedIds,
    assessments,
    interviewFeedback,
    suggestedRating: suggested.rating,
    suggestedRatingReason: suggested.reason,
    proposedWeaknesses: [],
    evaluatorType: input.manualAssessments?.length ? "manual" : "static",
    warnings,
  };
}

export interface SuggestedRatingInput {
  mode: "learning" | "practice";
  hasTargetReviewItem: boolean;
  solutionExposed: boolean;
  assistanceUsed: readonly string[];
  latestRunVerdict: string | null;
  assessments: readonly Pick<AssessmentRecord, "verdict" | "required">[];
}

/**
 * Advisory suggestion only — NEVER auto-written to FSRS (ADR-0004 §3, ADR-0007 §2).
 */
export function deriveConservativeSuggestedRating(
  input: SuggestedRatingInput,
): { rating: FsrsRating | null; reason: string | null } {
  if (input.mode === "learning") {
    return {
      rating: null,
      reason: "Learning mode records evidence without FSRS recall grading.",
    };
  }
  if (!input.hasTargetReviewItem) {
    return {
      rating: null,
      reason: "No target ReviewItem attached to this session.",
    };
  }
  if (input.solutionExposed) {
    return {
      rating: "again",
      reason: "Solution was revealed, so unaided recall was not established.",
    };
  }

  const anyFail = input.assessments.some((a) => a.verdict === "fail");
  if (anyFail || input.latestRunVerdict === "WA" || input.latestRunVerdict === "RE") {
    return {
      rating: "again",
      reason: "One or more checks or rubric criteria failed; consider re-testing.",
    };
  }

  const required = input.assessments.filter(a => a.required);
  if (!required.length || required.some(a => a.verdict === "unassessed")) {
    return {
      rating: null,
      reason: "Required checks are incomplete. Skip the suggestion or grade manually.",
    };
  }
  const hadHints = input.assistanceUsed.length > 0;
  const anyPartial = input.assessments.some((a) => a.verdict === "partial");
  if (hadHints || anyPartial) {
    return {
      rating: "hard",
      reason: "Assistance or a partial result was recorded. Confirm how much you recalled.",
    };
  }

  if (!input.latestRunVerdict || input.latestRunVerdict === "AC") {
    return {
      rating: "good",
      reason: "Independent check passed; adjust to Easy if effortless or Hard if strained.",
    };
  }

  return {
    rating: null,
    reason: "Insufficient evidence to suggest a recall rating; skip or grade manually.",
  };
}

export function buildEmptyInvalidatedAssessmentSummary(
  assessments: readonly AssessmentRecord[],
): AssessmentRecord[] {
  return assessments.map((a) => ({
    ...a,
    evidenceInvalidated: true,
  }));
}
