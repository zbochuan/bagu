import type {
  CardRecord,
  CardSnapshotRecord,
  CardType,
  ReviewItem,
  RubricCriterion,
  WeaknessItemRecord,
  WeaknessStatus,
} from "@/core/contracts";
import type { FsrsPort, RepositoryBundle } from "@/core/ports";
import { ApplicationError } from "./errors";

function isShortDrill(card: CardRecord) {
  return card.type === "syntax_drill" && card.timeBudgetMin <= 3;
}

export interface DrillMatch {
  cardId: string;
  title: string;
  type: CardType;
}

/**
 * Finds the best card to attach a targeted skill_task ReviewItem.
 * Prefers an explicit targetCardId when given; otherwise prefers a
 * 3-minute syntax_drill matching the skillId, then any matching card.
 * Never falls back to an unrelated card.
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
  return matching.find(isShortDrill) ?? matching[0] ?? null;
}

/**
 * Maps each skillId to a matching 3-minute syntax_drill card when one exists.
 */
export function resolveDrillMatchesForSkills(
  cards: readonly CardRecord[],
  skillIds: Iterable<string>,
): Record<string, DrillMatch> {
  const drills = cards.filter(isShortDrill);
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

/**
 * Returns a read-time scoped view of a CardSnapshot when the session is bound
 * to a targeted `skill_task` ReviewItem. Leaves the immutable stored snapshot
 * untouched while keeping the learner prompt, time budget, and evaluated rubric
 * strictly focused on the targeted skill (especially when no 3-minute
 * `syntax_drill` card exists and a larger multi-skill card hosts the check).
 */
export function scopeSnapshotForReviewItem(
  snapshot: CardSnapshotRecord,
  reviewItem: ReviewItem | null,
): CardSnapshotRecord {
  if (
    !reviewItem ||
    reviewItem.targetType !== "skill_task" ||
    !reviewItem.skillId
  ) {
    return snapshot;
  }

  const skillId = reviewItem.skillId;
  const matchingRubric = snapshot.payload.rubric.filter(
    (r) => r.skill_id === skillId,
  );
  const alreadyFocusedDrill =
    snapshot.payload.type === "syntax_drill" &&
    snapshot.payload.rubric.length > 0 &&
    matchingRubric.length === snapshot.payload.rubric.length;

  if (alreadyFocusedDrill) {
    return snapshot;
  }

  const focusedRubric: RubricCriterion[] =
    matchingRubric.length > 0
      ? matchingRubric
      : [
          {
            id: "targeted_check",
            skill_id: skillId,
            required: true,
            title: reviewItem.prompt,
            description: reviewItem.successCondition,
            criteria: [reviewItem.successCondition],
          },
        ];

  // A runnable drill needs the original function contract, examples and
  // budget even when only one of its skills is up for review.
  if (snapshot.payload.type === "syntax_drill") {
    return {
      ...snapshot,
      payload: {
        ...snapshot.payload,
        skill_ids: [skillId],
        rubric: focusedRubric,
        follow_up_prompts: [],
      },
    };
  }

  const promptMarkdown = [
    `# Targeted Check: \`${skillId}\``,
    "",
    reviewItem.prompt,
    "",
    ...(snapshot.payload.type === "bagu"
      ? ["## Success Condition", reviewItem.successCondition]
      : [
          "Focus on the step above. You do not need to rewrite the full solution.",
          "",
          "## Original task for context",
          snapshot.payload.prompt_markdown,
        ]),
  ].join("\n");

  return {
    ...snapshot,
    payload: {
      ...snapshot.payload,
      title: `Targeted Check: ${skillId}`,
      skill_ids: [skillId],
      prompt_markdown: promptMarkdown,
      rubric: focusedRubric,
      follow_up_prompts: [],
      time_budget_min: Math.min(snapshot.payload.time_budget_min, 3),
    },
  };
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
 * Validates that a skillId exists in the skill catalog before writing
 * weakness or review_item rows that reference skills(id).
 */
export async function assertSkillExistsInTxn(
  txRepos: RepositoryBundle,
  skillId: string,
): Promise<void> {
  const skill = await txRepos.skills.findById(skillId);
  if (!skill) {
    throw new ApplicationError(
      "VALIDATION_ERROR",
      `Cannot enroll unknown skill "${skillId}". It is not in the skill catalog; uncheck it or sync content first.`,
    );
  }
}

/**
 * Idempotently links or creates an active skill_task ReviewItem for a weakness
 * and promotes a `proposed` weakness to `confirmed`.
 */
export async function ensureTargetedReviewItemInTxn(
  params: EnsureTargetedReviewItemParams,
): Promise<EnsureTargetedReviewItemResult> {
  const { txRepos, weakness, fsrs, now, nowIso, nextId } = params;
  await assertSkillExistsInTxn(txRepos, weakness.skillId);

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
      "VALIDATION_ERROR",
      `No card covers skill "${weakness.skillId}" to host a targeted ReviewItem.`,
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
