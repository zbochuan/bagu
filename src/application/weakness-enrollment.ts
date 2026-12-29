import type {
  CardRecord,
  CardType,
  ReviewItem,
  WeaknessItemRecord,
  WeaknessStatus,
} from "@/core/contracts";
import type { FsrsPort, RepositoryBundle } from "@/core/ports";
import { ApplicationError } from "./errors";

export interface DrillMatch {
  cardId: string;
  title: string;
  type: CardType;
}

/**
 * Finds the best card to attach a targeted skill_task ReviewItem.
 * Prefers an explicit targetCardId when given; otherwise prefers a
 * 3-minute syntax_drill matching the skillId, then any matching card,
 * and finally falls back to the first active card.
 */
export function findPreferredCardForSkill(
  cards: readonly CardRecord[],
  skillId: string,
  explicitCardId?: string,
): CardRecord | null {
  if (explicitCardId) {
    return cards.find((c) => c.id === explicitCardId) ?? null;
  }
  const matching = cards.filter((c) => c.skillIds.includes(skillId));
  return (
    matching.find((c) => c.type === "syntax_drill") ??
    matching[0] ??
    cards[0] ??
    null
  );
}

/**
 * Maps each skillId to a matching 3-minute syntax_drill card when one exists.
 */
export function resolveDrillMatchesForSkills(
  cards: readonly CardRecord[],
  skillIds: Iterable<string>,
): Record<string, DrillMatch> {
  const drills = cards.filter((c) => c.type === "syntax_drill");
  const matches: Record<string, DrillMatch> = {};
  for (const skillId of skillIds) {
    if (matches[skillId]) continue;
    const match = drills.find((c) => c.skillIds.includes(skillId));
    if (match) {
      matches[skillId] = {
        cardId: match.id,
        title: match.title,
        type: match.type,
      };
    }
  }
  return matches;
}

export interface EnsureTargetedReviewItemParams {
  txRepos: RepositoryBundle;
  weakness: WeaknessItemRecord;
  fsrs: FsrsPort;
  now: Date;
  nowIso: string;
  nextId: (prefix: string) => string;
  prompt?: string;
  successCondition?: string;
  targetCardId?: string;
}

export interface EnsureTargetedReviewItemResult {
  weakness: WeaknessItemRecord;
  reviewItem: ReviewItem;
  targetCard: CardRecord | null;
  previousStatus: WeaknessStatus;
  reusedExisting: boolean;
}

/**
 * Idempotently links or creates an active skill_task ReviewItem for a weakness
 * and promotes a `proposed` weakness to `confirmed`.
 */
export async function ensureTargetedReviewItemInTxn(
  params: EnsureTargetedReviewItemParams,
): Promise<EnsureTargetedReviewItemResult> {
  const { txRepos, weakness, fsrs, now, nowIso, nextId } = params;
  const previousStatus = weakness.status;
  const targetTaskKey = `${weakness.skillId}.targeted`;
  const existingItem =
    await txRepos.reviewItems.findActiveByTaskKey(targetTaskKey);

  if (existingItem) {
    const targetCard = await txRepos.cards.findById(existingItem.cardId);
    const updated: WeaknessItemRecord = {
      ...weakness,
      status: weakness.status === "proposed" ? "confirmed" : weakness.status,
      proposedReviewItemId: existingItem.id,
      updatedAt: nowIso,
    };
    await txRepos.weaknesses.upsert(updated);
    return {
      weakness: updated,
      reviewItem: existingItem,
      targetCard,
      previousStatus,
      reusedExisting: true,
    };
  }

  let card: CardRecord | null = null;
  if (params.targetCardId) {
    card = await txRepos.cards.findById(params.targetCardId);
    if (!card) {
      throw new ApplicationError(
        "NOT_FOUND",
        `Card "${params.targetCardId}" not found.`,
      );
    }
  } else {
    const allCards = await txRepos.cards.list();
    card = findPreferredCardForSkill(allCards, weakness.skillId);
  }

  if (!card) {
    throw new ApplicationError(
      "NOT_FOUND",
      "No card available to attach the targeted ReviewItem.",
    );
  }

  const newItem: ReviewItem = {
    id: nextId("ri"),
    cardId: card.id,
    skillId: weakness.skillId,
    taskKey: targetTaskKey,
    targetType: "skill_task",
    prompt:
      params.prompt?.trim() ||
      `Targeted check for skill "${weakness.skillId}": ${weakness.title}`,
    successCondition:
      params.successCondition?.trim() ||
      `Pass an independent check on "${weakness.skillId}" without hints or solution exposure.`,
    compatibleSnapshotDigest: card.activeSnapshotDigest,
    status: "active",
    version: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await txRepos.reviewItems.upsert(newItem);
  const initialState = fsrs.createInitialState(newItem.id, now);
  await txRepos.fsrs.upsertState(initialState);

  const updated: WeaknessItemRecord = {
    ...weakness,
    status: weakness.status === "proposed" ? "confirmed" : weakness.status,
    proposedReviewItemId: newItem.id,
    updatedAt: nowIso,
  };
  await txRepos.weaknesses.upsert(updated);
  return {
    weakness: updated,
    reviewItem: newItem,
    targetCard: card,
    previousStatus,
    reusedExisting: false,
  };
}
