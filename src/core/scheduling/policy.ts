import { hot100 } from "../hot100";
import type {
  CardRecord,
  FsrsRating,
  FsrsStateRecord,
  ReviewItem,
  SessionMode,
} from "../contracts";

export interface RatingEligibilityInput {
  mode: SessionMode;
  targetReviewItemId: string | null;
  requestedRating: FsrsRating | null;
  solutionExposed: boolean;
  hasUnaidedPassEvidence?: boolean;
}

export interface RatingEligibilityResult {
  shouldGrade: boolean;
  effectiveRating: FsrsRating | null;
  rejectedReason: string | null;
  warning: string | null;
}

/**
 * ADR-0004 §3 & ADR-0005 §1:
 * - Learning mode NEVER writes FSRS review logs or mutates fsrs_states.
 * - Practice mode allows skipping (rating = null) or explicit user-confirmed rating
 *   ONLY for the single target review_item_id attached to the session.
 * - Whole-card grade NEVER grades any proposed sub-skill ReviewItem.
 * - Revealed solution warns that unaided success cannot be established.
 */
export function evaluateRatingPolicy(
  input: RatingEligibilityInput,
): RatingEligibilityResult {
  if (input.mode === "learning") {
    return {
      shouldGrade: false,
      effectiveRating: null,
      rejectedReason:
        input.requestedRating !== null
          ? "Learning mode cannot record an FSRS recall grade."
          : null,
      warning: null,
    };
  }

  if (input.requestedRating === null) {
    return {
      shouldGrade: false,
      effectiveRating: null,
      rejectedReason: null,
      warning: null,
    };
  }

  if (!input.targetReviewItemId) {
    return {
      shouldGrade: false,
      effectiveRating: null,
      rejectedReason:
        "Cannot record an FSRS grade when no target ReviewItem is attached to this session.",
      warning: null,
    };
  }

  let warning: string | null = null;
  if (input.solutionExposed && input.requestedRating !== "again") {
    warning =
      "Solution was revealed during this attempt; unaided recall was not established.";
  }

  return {
    shouldGrade: true,
    effectiveRating: input.requestedRating,
    rejectedReason: null,
    warning,
  };
}

export interface DueQueueEntry {
  reviewItem: ReviewItem;
  fsrsState: FsrsStateRecord;
  card: CardRecord | null;
}

/**
 * Orders due items by due timestamp ascending (oldest overdue first),
 * then by targetType (skill_task before whole card on tie), then item id.
 */
export function orderDueQueue(
  entries: readonly DueQueueEntry[],
): DueQueueEntry[] {
  return [...entries].sort((a, b) => {
    const dueDiff = a.fsrsState.due.localeCompare(b.fsrsState.due);
    if (dueDiff !== 0) return dueDiff;
    if (a.reviewItem.targetType !== b.reviewItem.targetType) {
      return a.reviewItem.targetType === "skill_task" ? -1 : 1;
    }
    return a.reviewItem.id.localeCompare(b.reviewItem.id);
  });
}

/**
 * Picks a starter exercise when the due queue is empty (ADR-0004 §3.4).
 * Suggest the next unpassed Hot 100 problem, then the AI starter.
 */
export function selectStarterExercise(
  cards: readonly CardRecord[],
  passedIds: readonly string[] = [],
): CardRecord | null {
  const active = cards.filter((c) => c.archivedAt === null);
  if (active.length === 0) return null;
  const passed = new Set(passedIds);
  const byId = new Map(active.map(c => [c.id, c]));
  for (const id of hot100.keys()) {
    if (!passed.has(id) && byId.has(id)) return byId.get(id)!;
  }
  const preferred = active.find((c) => c.id === "attention.self");
  if (preferred) return preferred;
  const coding = active.find((c) => c.type === "ai_coding");
  return coding ?? active[0]!;
}
