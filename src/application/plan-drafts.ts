import type { CardRecord, SessionRecord } from "@/core/contracts";
import type { RepositoryBundle } from "@/core/ports";
import { estimateDueMinutes, type DailyPlanResult, type DailyPlanTask } from "@/core/scheduling";
import type { CommandCenterOptions } from "./types";

export async function attachPlanDrafts(
  plan: DailyPlanResult,
  drafts: readonly SessionRecord[],
  cards: ReadonlyMap<string, CardRecord>,
  repos: Pick<RepositoryBundle, "reviewItems">,
  options?: CommandCenterOptions,
) {
  const candidates = drafts.filter(d => d.mode === "practice" && !d.parentSessionId);
  const bound = candidates.find(d => d.id === options?.resumeSessionId);
  const current = options?.resumeIds?.[0];

  // An accepted run can still be waiting for a follow-up. A separate attempt
  // can also change the card's due date while this exact draft stays open.
  if (bound && current && plan.tasks[0]?.id !== current) {
    const card = cards.get(bound.cardId);
    const excluded = options?.excludeIds ?? [];
    if (card && !card.archivedAt && !excluded.includes(current) && !excluded.includes(card.id)) {
      const task = await restoreBoundTask(current, card, bound, repos);
      if (task) {
        plan.tasks.unshift({ ...task, draftId: bound.id });
        plan.totalEstimatedMinutes += task.estimatedMinutes;
      }
    }
  }

  await Promise.all(plan.tasks.map(async task => {
    if (task.draftId) return;
    const sameCard = candidates.filter(d => d.cardId === task.card.id);
    if (!sameCard.length) return;
    const whole = task.reviewItemId ? null : await repos.reviewItems.findActiveByTaskKey(task.card.taskKey);
    const target = task.reviewItemId ?? (whole?.cardId === task.card.id ? whole.id : null);
    const matching = sameCard.filter(d => d.reviewItemId === target);
    task.draftId = (matching.find(d => d.id === bound?.id) ?? matching[0])?.id;
  }));

  if (bound && candidates.some(d =>
    d.id !== bound.id && d.cardId === bound.cardId && d.reviewItemId === bound.reviewItemId
  )) {
    for (const task of plan.tasks) {
      if (task.draftId === bound.id) task.hasSeparateDraft = true;
    }
  }
}

async function restoreBoundTask(
  id: string,
  card: CardRecord,
  draft: SessionRecord,
  repos: Pick<RepositoryBundle, "reviewItems">,
): Promise<DailyPlanTask | null> {
  if (id === card.id) {
    const whole = await repos.reviewItems.findActiveByTaskKey(card.taskKey);
    if ((whole?.cardId === card.id ? whole.id : null) !== draft.reviewItemId) return null;
    return { id, card, reason: "new", estimatedMinutes: Math.max(3, card.timeBudgetMin) };
  }
  if (id !== draft.reviewItemId) return null;
  const reviewItem = await repos.reviewItems.findById(id);
  if (reviewItem?.status !== "active" || reviewItem.cardId !== card.id) return null;
  return {
    id,
    card,
    reviewItemId: id,
    reason: "due",
    estimatedMinutes: estimateDueMinutes({ reviewItem }, card),
    subtitle: reviewItem.targetType === "skill_task" ? reviewItem.prompt : undefined,
  };
}
