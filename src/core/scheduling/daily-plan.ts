import { hot100 } from "../hot100";
import type {
  CardRecord,
  CardType,
  WeaknessItemRecord,
} from "../contracts";
import type { DueQueueEntry } from "./policy";

export const DAILY_PLAN_PRESETS = [15, 30, 45, 60] as const;
export const DEFAULT_DAILY_PLAN_MINUTES = 30;

export type DailyPlanReason = "due" | "weakness" | "new";

export interface DailyPlanTask {
  id: string;
  card: CardRecord;
  reviewItemId?: string;
  reason: DailyPlanReason;
  estimatedMinutes: number;
  subtitle?: string;
  draftId?: string;
  /** The bound plan draft also has a matching attempt available outside the plan. */
  hasSeparateDraft?: boolean;
}

export interface BuildDailyPlanInput {
  budgetMinutes?: number;
  dueQueue: readonly DueQueueEntry[];
  weaknesses: readonly WeaknessItemRecord[];
  cards: readonly CardRecord[];
  passedIds?: readonly string[];
  deferredIds?: readonly string[];
  swappedIds?: readonly string[];
  /** Keep the launched order, but only for tasks that are still eligible. */
  resumeIds?: readonly string[];
}

export interface DailyPlanResult {
  budgetMinutes: number;
  totalEstimatedMinutes: number;
  tasks: DailyPlanTask[];
  remainingCandidatesCount: number;
}

const INTERLEAVE_ORDER: readonly CardType[] = [
  "ai_coding",
  "leetcode",
  "bagu",
  "syntax_drill",
];

function clampBudget(minutes?: number): number {
  if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes <= 0) {
    return DEFAULT_DAILY_PLAN_MINUTES;
  }
  return Math.max(5, Math.min(240, Math.round(minutes)));
}

export function estimateDueMinutes(entry: Pick<DueQueueEntry, "reviewItem">, card: CardRecord): number {
  if (entry.reviewItem.targetType === "skill_task" && card.type !== "syntax_drill") {
    return Math.min(3, card.timeBudgetMin);
  }
  return Math.max(3, card.timeBudgetMin);
}

/**
 * Interleaves tasks within the same priority band so adjacent tasks vary by
 * card type whenever possible, preserving relative order inside each type.
 */
function interleaveByCardType(tasks: DailyPlanTask[]): DailyPlanTask[] {
  if (tasks.length <= 2) return tasks;
  const buckets = new Map<CardType, DailyPlanTask[]>();
  for (const t of INTERLEAVE_ORDER) buckets.set(t, []);
  for (const task of tasks) {
    const bucket = buckets.get(task.card.type);
    if (bucket) bucket.push(task);
    else buckets.set(task.card.type, [task]);
  }

  const out: DailyPlanTask[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const type of INTERLEAVE_ORDER) {
      const bucket = buckets.get(type);
      if (bucket && bucket.length > 0) {
        out.push(bucket.shift()!);
        added = true;
      }
    }
  }
  return out;
}

function buildNewCardCandidates(
  activeCards: readonly CardRecord[],
  passedSet: ReadonlySet<string>,
  usedCardIds: ReadonlySet<string>,
  excludedIds: ReadonlySet<string>,
): DailyPlanTask[] {
  const unpassed = activeCards.filter(
    (c) => !passedSet.has(c.id) && !usedCardIds.has(c.id) && !excludedIds.has(c.id),
  );

  const byType = new Map<CardType, CardRecord[]>();
  for (const type of INTERLEAVE_ORDER) byType.set(type, []);
  for (const card of unpassed) {
    byType.get(card.type)?.push(card);
  }

  // Sort leetcode cards in Hot 100 order; AI coding / bagu / drills by timeBudgetMin asc then id
  byType.get("leetcode")?.sort((a, b) => {
    const oa = hot100.get(a.id)?.order ?? 9999;
    const ob = hot100.get(b.id)?.order ?? 9999;
    return oa - ob || a.id.localeCompare(b.id);
  });
  for (const type of ["ai_coding", "bagu", "syntax_drill"] as const) {
    byType.get(type)?.sort(
      (a, b) => a.timeBudgetMin - b.timeBudgetMin || a.id.localeCompare(b.id),
    );
  }

  const interleaved: DailyPlanTask[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const type of INTERLEAVE_ORDER) {
      const bucket = byType.get(type);
      if (bucket && bucket.length > 0) {
        const card = bucket.shift()!;
        interleaved.push({
          id: card.id,
          card,
          reason: "new",
          estimatedMinutes: Math.max(3, card.timeBudgetMin),
        });
        added = true;
      }
    }
  }
  return interleaved;
}

/**
 * Pure interview-date-free Daily Plan scheduler (ADR-0010 §2.4).
 * Priority: due FSRS items -> confirmed/improving weaknesses -> new cards,
 * interleaved across card types and fitted into the user's available minutes.
 * Deferring or swapping only filters the current plan view and never mutates
 * FSRS due timestamps.
 */
export function buildDailyPlan(input: BuildDailyPlanInput): DailyPlanResult {
  const budgetMinutes = clampBudget(input.budgetMinutes);
  const excludedIds = new Set<string>([
    ...(input.deferredIds ?? []),
    ...(input.swappedIds ?? []),
  ]);
  const activeCards = input.cards.filter((c) => c.archivedAt === null);
  const passedSet = new Set(input.passedIds ?? []);

  const dueCandidates: DailyPlanTask[] = [];
  const usedCardIds = new Set<string>();

  for (const entry of input.dueQueue) {
    const card = entry.card;
    if (!card || card.archivedAt !== null) continue;
    const taskId = entry.reviewItem.id;
    if (excludedIds.has(taskId) || excludedIds.has(card.id)) {
      // Prevent deferred/swapped reviews from reappearing as weakness or new cards.
      usedCardIds.add(card.id);
      continue;
    }
    dueCandidates.push({
      id: taskId,
      card,
      reviewItemId: entry.reviewItem.id,
      reason: "due",
      estimatedMinutes: estimateDueMinutes(entry, card),
      subtitle:
        entry.reviewItem.targetType === "skill_task"
          ? entry.reviewItem.prompt
          : undefined,
    });
    usedCardIds.add(card.id);
  }

  const weaknessCandidates: DailyPlanTask[] = [];
  const actionableWeaknesses = input.weaknesses.filter(
    (w) => w.status === "confirmed" || w.status === "improving",
  );
  for (const w of actionableWeaknesses) {
    const matching = activeCards.filter(
      (c) =>
        !usedCardIds.has(c.id) &&
        !excludedIds.has(c.id) &&
        c.skillIds.includes(w.skillId),
    );
    if (matching.length === 0) continue;
    // Prefer 3-minute syntax drill for targeted weakness recovery
    const preferred =
      matching.sort((a, b) => a.timeBudgetMin - b.timeBudgetMin).find(c => c.type === "syntax_drill") ??
      matching[0]!;
    weaknessCandidates.push({
      id: preferred.id,
      card: preferred,
      reason: "weakness",
      estimatedMinutes: Math.max(3, preferred.timeBudgetMin),
      subtitle: w.title,
    });
    usedCardIds.add(preferred.id);
  }

  const newCandidates = buildNewCardCandidates(
    activeCards,
    passedSet,
    usedCardIds,
    excludedIds,
  );

  const orderedPools: DailyPlanTask[][] = [
    interleaveByCardType(dueCandidates),
    interleaveByCardType(weaknessCandidates),
    newCandidates,
  ];

  if (input.resumeIds?.length) {
    const eligible = new Map(orderedPools.flat().map(task => [task.id, task]));
    const tasks: DailyPlanTask[] = [];
    for (const id of new Set(input.resumeIds)) {
      const task = eligible.get(id);
      if (task) tasks.push(task);
    }
    return {
      tasks,
      budgetMinutes,
      totalEstimatedMinutes: tasks.reduce((sum, task) => sum + task.estimatedMinutes, 0),
      remainingCandidatesCount: eligible.size - tasks.length,
    };
  }

  const selected: DailyPlanTask[] = [];
  let usedMinutes = 0;
  let remainingCandidatesCount = 0;
  let firstCandidate: DailyPlanTask | null = null;

  for (const pool of orderedPools) {
    for (const task of pool) {
      if (!firstCandidate) firstCandidate = task;
      if (usedMinutes + task.estimatedMinutes <= budgetMinutes) {
        selected.push(task);
        usedMinutes += task.estimatedMinutes;
      } else {
        remainingCandidatesCount += 1;
      }
    }
  }

  // Fallback to the first oversized candidate only when nothing fits the budget.
  if (selected.length === 0 && firstCandidate) {
    selected.push(firstCandidate);
    usedMinutes = firstCandidate.estimatedMinutes;
    remainingCandidatesCount = Math.max(0, remainingCandidatesCount - 1);
  }

  return {
    budgetMinutes,
    totalEstimatedMinutes: usedMinutes,
    tasks: selected,
    remainingCandidatesCount,
  };
}
