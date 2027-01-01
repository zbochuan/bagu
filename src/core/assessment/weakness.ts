import type {
  AssessmentRecord,
  ObservationRecord,
  WeaknessItemRecord,
  WeaknessStatus,
} from "../contracts";

/**
 * ADR-0007 §3.1:
 * - Deduplicate observations by event ID
 * - Count at most one finding per skill per session
 * - Repeated syntax_lookup alone NEVER activates a weakness
 */
export function isSyntaxLookupOnly(
  observations: readonly ObservationRecord[],
  assessments: readonly AssessmentRecord[],
  skillId: string,
): boolean {
  const skillAssessments = assessments.filter((a) => a.skillId === skillId);
  const hasRealFailure = skillAssessments.some(
    (a) => a.verdict === "fail" || a.verdict === "partial",
  );
  if (hasRealFailure) return false;

  const activeObs = observations.filter((o) => o.deletedAt === null);
  const hasLookup = activeObs.some((o) => o.eventType === "syntax_lookup");
  return hasLookup;
}

export interface WeaknessCandidate {
  skillId: string;
  taskKey: string | null;
  title: string;
  description: string;
  supportingAssessmentIds: string[];
  hasFailure: boolean;
  isIndependentFailure: boolean;
}

/**
 * Extracts at most ONE weakness candidate per skill for a given session.
 * Repeated syntax lookups with no failing/partial assessment yield NO candidate.
 */
export function extractWeaknessCandidatesFromSession(params: {
  assessments: readonly AssessmentRecord[];
  observations: readonly ObservationRecord[];
  defaultTaskKey: string | null;
  solutionExposed: boolean;
  hadAssistance: boolean;
}): WeaknessCandidate[] {
  const activeObsIds = new Set(
    params.observations.filter((o) => o.deletedAt === null).map((o) => o.id),
  );

  // Deduplicate by event/assessment ID
  const seenAssessmentIds = new Set<string>();
  const bySkill = new Map<string, AssessmentRecord[]>();

  for (const a of params.assessments) {
    if (seenAssessmentIds.has(a.id)) continue;
    seenAssessmentIds.add(a.id);
    if (a.evidenceInvalidated) continue;
    if (a.verdict !== "fail" && a.verdict !== "partial") continue;

    // Require valid non-deleted evidence or explicit failure verdict
    const list = bySkill.get(a.skillId) ?? [];
    list.push(a);
    bySkill.set(a.skillId, list);
  }

  void activeObsIds;
  const candidates: WeaknessCandidate[] = [];

  for (const [skillId, skillAssessments] of bySkill.entries()) {
    const hasFailure = skillAssessments.some((a) => a.verdict === "fail");
    const isIndependentFailure =
      hasFailure && !params.solutionExposed && !params.hadAssistance;

    const first = skillAssessments[0]!;
    candidates.push({
      skillId,
      taskKey: params.defaultTaskKey,
      title: `Gap in ${skillId}`,
      description: first.rationale || `Observed ${first.verdict} on ${first.criterionId}.`,
      supportingAssessmentIds: skillAssessments.map((a) => a.id),
      hasFailure,
      isIndependentFailure,
    });
  }

  return candidates;
}

export interface UpdateWeaknessInput {
  existing: WeaknessItemRecord | null;
  candidate: WeaknessCandidate;
  sessionId: string;
  isTargetedCheckForSkill: boolean;
  nowIso: string;
  nextId: (prefix: string) => string;
}

/**
 * Computes next WeaknessItemRecord status according to ADR-0007 §3.2:
 * - Proposed on supported shortfall
 * - Confirmed only on independent failure on a targeted check or explicit user confirmation
 * - Never re-activates a dismissed item automatically
 * - Counts at most 1 evidence/attempt per session
 */
export function applyWeaknessCandidate(
  input: UpdateWeaknessInput,
): WeaknessItemRecord {
  const { existing, candidate, sessionId, isTargetedCheckForSkill, nowIso } = input;

  if (!existing) {
    const initialStatus: WeaknessStatus =
      candidate.isIndependentFailure && isTargetedCheckForSkill
        ? "confirmed"
        : "proposed";
    return {
      id: input.nextId("weak"),
      skillId: candidate.skillId,
      taskKey: candidate.taskKey,
      title: candidate.title,
      description: candidate.description,
      status: initialStatus,
      evidenceCount: 1,
      distinctAttemptCount: 1,
      severityScore: candidate.hasFailure ? 1 : 0.5,
      latestSessionId: sessionId,
      supportingAssessmentIds: [...new Set(candidate.supportingAssessmentIds)],
      proposedReviewItemId: null,
      firstSeenAt: nowIso,
      lastSeenAt: nowIso,
      updatedAt: nowIso,
    };
  }

  if (existing.status === "dismissed") {
    return existing;
  }

  const alreadyCountedSession = existing.latestSessionId === sessionId;
  const mergedAssessmentIds = [
    ...new Set([
      ...existing.supportingAssessmentIds,
      ...candidate.supportingAssessmentIds,
    ]),
  ];

  let nextStatus: WeaknessStatus = existing.status;
  if (
    candidate.isIndependentFailure &&
    isTargetedCheckForSkill &&
    (existing.status === "proposed" || existing.status === "improving")
  ) {
    nextStatus = "confirmed";
  }

  return {
    ...existing,
    status: nextStatus,
    evidenceCount: alreadyCountedSession
      ? existing.evidenceCount
      : existing.evidenceCount + 1,
    distinctAttemptCount: alreadyCountedSession
      ? existing.distinctAttemptCount
      : existing.distinctAttemptCount + 1,
    severityScore: Math.min(
      5,
      existing.severityScore + (alreadyCountedSession ? 0 : candidate.hasFailure ? 1 : 0.5),
    ),
    latestSessionId: sessionId,
    supportingAssessmentIds: mergedAssessmentIds,
    description: candidate.description || existing.description,
    lastSeenAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Updates an existing confirmed/improving weakness when a later independent
 * check passes on the same skill.
 */
export function applyIndependentPassToWeakness(
  existing: WeaknessItemRecord,
  isDifferentVariant: boolean,
  sessionId: string,
  nowIso: string,
): WeaknessItemRecord {
  if (existing.status !== "confirmed" && existing.status !== "improving") {
    return existing;
  }
  const nextStatus: WeaknessStatus =
    existing.status === "improving" && isDifferentVariant
      ? "resolved"
      : "improving";
  return {
    ...existing,
    status: nextStatus,
    latestSessionId: sessionId,
    lastSeenAt: nowIso,
    updatedAt: nowIso,
  };
}

export interface TransferCheckRecord {
  skillId: string;
  confirmedAt: string;
  /** First later eligible variant attempt for this confirmed gap, if any. */
  firstEligibleAttempt: {
    variantCardId: string;
    isDifferentVariant: boolean;
    hadHints: boolean;
    hadLookups: boolean;
    hadAutocomplete: boolean;
    solutionExposed: boolean;
    verdict: "pass" | "partial" | "fail" | "unassessed";
    evidenceInvalidated: boolean;
  } | null;
}

export function isEligibleTransferAttempt(attempt: NonNullable<TransferCheckRecord["firstEligibleAttempt"]>) {
  return attempt.isDifferentVariant && !attempt.hadHints && !attempt.hadLookups &&
    !attempt.hadAutocomplete && !attempt.solutionExposed && !attempt.evidenceInvalidated &&
    attempt.verdict !== "unassessed";
}

export interface TransferMetric {
  confirmedGapsCount: number;
  checkedGapsCount: number;
  passedChecksCount: number;
  passRate: number | null;
  checkCoverageRate: number | null;
  insufficientData: boolean;
  displayPassRate: string;
  displayCoverageRate: string;
}

/**
 * ADR-0007 §3.3:
 * Transfer metric uses the first later eligible variant per confirmed gap.
 * Requires: different variant, no hints/lookups/autocomplete/prior solution exposure, valid assessment.
 * 0 denominator MUST report insufficient data.
 */
export function computeTransferMetric(
  confirmedGaps: readonly TransferCheckRecord[],
): TransferMetric {
  const confirmedGapsCount = confirmedGaps.length;
  let checkedGapsCount = 0;
  let passedChecksCount = 0;

  for (const gap of confirmedGaps) {
    const attempt = gap.firstEligibleAttempt;
    if (!attempt) continue;
    if (!isEligibleTransferAttempt(attempt)) continue;
    checkedGapsCount += 1;
    if (attempt.verdict === "pass") {
      passedChecksCount += 1;
    }
  }

  const passRate =
    checkedGapsCount === 0 ? null : passedChecksCount / checkedGapsCount;
  const checkCoverageRate =
    confirmedGapsCount === 0 ? null : checkedGapsCount / confirmedGapsCount;
  const insufficientData = checkedGapsCount === 0 || confirmedGapsCount === 0;

  return {
    confirmedGapsCount,
    checkedGapsCount,
    passedChecksCount,
    passRate,
    checkCoverageRate,
    insufficientData,
    displayPassRate:
      passRate === null
        ? "Insufficient data"
        : `${passedChecksCount}/${checkedGapsCount} (${Math.round(passRate * 100)}%)`,
    displayCoverageRate:
      checkCoverageRate === null
        ? "Insufficient data"
        : `${checkedGapsCount}/${confirmedGapsCount} (${Math.round(checkCoverageRate * 100)}%)`,
  };
}
