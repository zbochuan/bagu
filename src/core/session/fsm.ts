// @see doc/subsystems/session-and-scheduling.md
import type {
  CardType,
  EndReason,
  SessionMode,
  SessionRecord,
  SessionStage,
  Strictness,
} from "../contracts";

export const STRICTNESS_TARGET_PROBES: Record<Strictness, number> = {
  gentle: 2,
  standard: 3,
  pressure: 4,
};

export function targetProbesForStrictness(strictness: Strictness): number {
  return STRICTNESS_TARGET_PROBES[strictness];
}

export type ExaminerSuggestedAction =
  | "continue"
  | "ready_for_checklist"
  | "ready_for_debrief";

export type SessionErrorCode =
  | "INVALID_TRANSITION"
  | "VERSION_CONFLICT"
  | "DEADLINE_EXCEEDED"
  | "MODE_FORBIDDEN"
  | "STALE_OPERATION"
  | "ALREADY_COMPLETED";

export class SessionDomainError extends Error {
  constructor(
    public readonly code: SessionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "SessionDomainError";
  }
}

export const ACTIVE_STAGES: ReadonlySet<SessionStage> = new Set([
  "CODING",
  "FOLLOW_UP",
  "PROMPT",
  "DRILL_DOWN",
  "CHECKLIST_DIFF",
  "GUIDED_REVIEW",
  "DEBRIEF",
  "PAUSED",
]);

export const CODING_CARD_TYPES: ReadonlySet<CardType> = new Set([
  "ai_coding",
  "leetcode",
  "syntax_drill",
]);

export const ALLOWED_TRANSITIONS: Record<SessionStage, readonly SessionStage[]> = {
  CODING: ["CODING", "FOLLOW_UP", "GUIDED_REVIEW", "DEBRIEF", "PAUSED"],
  FOLLOW_UP: ["FOLLOW_UP", "GUIDED_REVIEW", "DEBRIEF", "PAUSED"],
  PROMPT: ["PROMPT", "DRILL_DOWN", "CHECKLIST_DIFF", "GUIDED_REVIEW", "DEBRIEF", "PAUSED"],
  DRILL_DOWN: ["DRILL_DOWN", "CHECKLIST_DIFF", "GUIDED_REVIEW", "DEBRIEF", "PAUSED"],
  CHECKLIST_DIFF: ["CHECKLIST_DIFF", "GUIDED_REVIEW", "DEBRIEF", "PAUSED"],
  GUIDED_REVIEW: ["GUIDED_REVIEW", "CODING", "PROMPT", "DEBRIEF", "COMPLETED", "PAUSED"],
  DEBRIEF: ["DEBRIEF", "GUIDED_REVIEW", "COMPLETED", "PAUSED"],
  PAUSED: [
    "CODING",
    "FOLLOW_UP",
    "PROMPT",
    "DRILL_DOWN",
    "CHECKLIST_DIFF",
    "GUIDED_REVIEW",
    "DEBRIEF",
  ],
  COMPLETED: [],
};

export function initialStageForCardType(cardType: CardType): SessionStage {
  return CODING_CARD_TYPES.has(cardType) ? "CODING" : "PROMPT";
}

export function isTerminalStage(stage: SessionStage): boolean {
  return stage === "COMPLETED";
}

export function isActiveStage(stage: SessionStage): boolean {
  return ACTIVE_STAGES.has(stage);
}

export function canTransition(from: SessionStage, to: SessionStage): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertTransition(from: SessionStage, to: SessionStage): void {
  if (from === "COMPLETED") {
    throw new SessionDomainError(
      "ALREADY_COMPLETED",
      `Session is already COMPLETED and cannot transition to ${to}.`,
    );
  }
  if (!canTransition(from, to)) {
    throw new SessionDomainError(
      "INVALID_TRANSITION",
      `Invalid session transition: ${from} -> ${to}.`,
    );
  }
}

export interface CommandGuardInput {
  session: Pick<SessionRecord, "stage" | "version" | "startedAt" | "endedAt">;
  expectedStage?: SessionStage | readonly SessionStage[];
  expectedVersion?: number;
  deadlineAtMs?: number | null;
  nowMs?: number;
}

/**
 * Validates optimistic concurrency tuple (stage, version, deadline).
 */
export function validateCommandGuard(input: CommandGuardInput): void {
  const { session, expectedStage, expectedVersion, deadlineAtMs, nowMs } = input;

  if (expectedStage !== undefined) {
    const allowed = Array.isArray(expectedStage) ? expectedStage : [expectedStage];
    if (!allowed.includes(session.stage)) {
      throw new SessionDomainError(
        "INVALID_TRANSITION",
        `Expected stage ${allowed.join(" | ")}, got ${session.stage}.`,
      );
    }
  }

  if (expectedVersion !== undefined && session.version !== expectedVersion) {
    throw new SessionDomainError(
      "VERSION_CONFLICT",
      `Session version conflict: expected ${expectedVersion}, current ${session.version}.`,
    );
  }

  if (deadlineAtMs != null && nowMs !== undefined && nowMs > deadlineAtMs) {
    throw new SessionDomainError(
      "DEADLINE_EXCEEDED",
      "Session deadline has been exceeded.",
    );
  }
}

export interface OperationFreshnessCheck {
  currentPendingOperationId: string | null;
  currentVersion: number;
  replyOperationId: string;
  replyDraftVersion: number;
}

export interface OperationFreshnessResult {
  fresh: boolean;
  reason?: "operation_mismatch" | "draft_version_mismatch";
}

/**
 * ADR-0005 §3.2: Match async runner/LLM replies to the operation_id and draft_version.
 * Stale replies must be discarded without mutating state.
 */
export function isOperationReplyFresh(
  check: OperationFreshnessCheck,
): OperationFreshnessResult {
  if (
    check.currentPendingOperationId !== null &&
    check.currentPendingOperationId !== check.replyOperationId
  ) {
    return { fresh: false, reason: "operation_mismatch" };
  }
  if (check.currentPendingOperationId === null && check.replyOperationId !== "") {
    return { fresh: false, reason: "operation_mismatch" };
  }
  if (check.currentVersion !== check.replyDraftVersion) {
    return { fresh: false, reason: "draft_version_mismatch" };
  }
  return { fresh: true };
}

export function shouldOfferFollowUp(cardType: CardType): boolean {
  // Syntax drills have no mandatory follow-up (ADR-0005 §1)
  return cardType === "ai_coding" || cardType === "leetcode";
}

export function canRevealSolution(
  mode: SessionMode,
  stage: SessionStage,
  endReason: EndReason | null,
): boolean {
  if (mode === "learning") return true;
  if (stage === "GUIDED_REVIEW" || stage === "DEBRIEF" || stage === "COMPLETED") {
    return true;
  }
  return endReason === "gave_up" || endReason === "timeout";
}

export function resolveResumeStage(
  session: Pick<SessionRecord, "stage" | "pausedFromStage">,
  cardType: CardType,
  deadlineAtMs: number | null,
  nowMs: number,
): { nextStage: SessionStage; timedOut: boolean; endReason: EndReason | null } {
  if (session.stage !== "PAUSED") {
    throw new SessionDomainError(
      "INVALID_TRANSITION",
      `Cannot resume session from stage ${session.stage}.`,
    );
  }
  if (deadlineAtMs != null && nowMs > deadlineAtMs) {
    return {
      nextStage: "DEBRIEF",
      timedOut: true,
      endReason: "timeout",
    };
  }
  const target = session.pausedFromStage ?? initialStageForCardType(cardType);
  assertTransition("PAUSED", target);
  return {
    nextStage: target,
    timedOut: false,
    endReason: null,
  };
}

export interface RecoverySnapshot {
  stage: SessionStage;
  draftCode: string;
  draftAnswer: string;
  elapsedSeconds: number;
  version: number;
  clearedStaleOperationId: string | null;
  shouldResumeToStage: SessionStage;
}

/**
 * Computes crash-recovery view from the last committed checkpoint.
 * Any dangling pendingOperationId from an interrupted async call is cleared
 * so the learner can immediately retry or continue cleanly.
 */
export function computeCrashRecoveryState(
  session: SessionRecord,
  cardType: CardType,
): RecoverySnapshot {
  const shouldResumeToStage =
    session.stage === "PAUSED"
      ? session.pausedFromStage ?? initialStageForCardType(cardType)
      : session.stage;

  return {
    stage: session.stage,
    draftCode: session.draftCode,
    draftAnswer: session.draftAnswer,
    elapsedSeconds: session.elapsedSeconds,
    version: session.version,
    clearedStaleOperationId: session.pendingOperationId,
    shouldResumeToStage,
  };
}

export function resolveTransitionAfterRun(
  cardType: CardType,
  verdict: string,
  currentStage: SessionStage,
): SessionStage {
  if (verdict !== "AC") {
    return currentStage;
  }
  if (shouldOfferFollowUp(cardType)) {
    return currentStage === "CODING" ? "FOLLOW_UP" : currentStage;
  }
  // Syntax drills complete straight to DEBRIEF on AC (no mandatory follow-up)
  return currentStage === "CODING" ? "DEBRIEF" : currentStage;
}

export function resolveTransitionAfterGiveUp(
  openGuidedReview: boolean,
): SessionStage {
  return openGuidedReview ? "GUIDED_REVIEW" : "DEBRIEF";
}

export function resolveTransitionAfterSubmit(
  cardType: CardType,
  currentStage: SessionStage,
  probeCount: number,
  targetProbes = 2,
  suggestedAction?: ExaminerSuggestedAction,
): SessionStage {
  if (cardType === "bagu") {
    if (currentStage === "PROMPT" || currentStage === "DRILL_DOWN") {
      if (suggestedAction === "ready_for_debrief") return "DEBRIEF";
      if (suggestedAction === "ready_for_checklist") return "CHECKLIST_DIFF";
      if (currentStage === "PROMPT") return "DRILL_DOWN";
      return probeCount >= targetProbes ? "CHECKLIST_DIFF" : "DRILL_DOWN";
    }
    if (currentStage === "CHECKLIST_DIFF") return "DEBRIEF";
    return currentStage;
  }
  // Coding / syntax drill explicit submission
  if (currentStage === "CODING") {
    if (suggestedAction === "ready_for_debrief") return "DEBRIEF";
    return shouldOfferFollowUp(cardType) ? "FOLLOW_UP" : "DEBRIEF";
  }
  if (currentStage === "FOLLOW_UP") {
    return suggestedAction === "continue" ? "FOLLOW_UP" : "DEBRIEF";
  }
  return currentStage;
}
