import type { CardType } from "@/core/contracts";
import { DEFAULT_DAILY_PLAN_MINUTES, type DailyPlanTask } from "@/core/scheduling";

const BUDGET_KEY = "bagu.daily_plan.budget_minutes.v1";
const QUEUE_KEY = "bagu.daily_plan.active_queue.v1";

export interface QueuedPlanStep {
  id: string;
  cardId: string;
  cardType: CardType;
  cardTitle: string;
  reviewItemId?: string;
  estimatedMinutes: number;
}

export function readSavedPlanBudget(): number {
  if (typeof window === "undefined") return DEFAULT_DAILY_PLAN_MINUTES;
  try {
    const raw = window.localStorage.getItem(BUDGET_KEY);
    if (!raw) return DEFAULT_DAILY_PLAN_MINUTES;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) && n >= 5 && n <= 240 ? n : DEFAULT_DAILY_PLAN_MINUTES;
  } catch {
    return DEFAULT_DAILY_PLAN_MINUTES;
  }
}

export function savePlanBudget(minutes: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BUDGET_KEY, String(minutes));
  } catch {
    // ignore storage errors
  }
}

export function saveActivePlanQueue(tasks: readonly DailyPlanTask[]): void {
  if (typeof window === "undefined") return;
  const steps: QueuedPlanStep[] = tasks.map((t) => ({
    id: t.id,
    cardId: t.card.id,
    cardType: t.card.type,
    cardTitle: t.card.title,
    reviewItemId: t.reviewItemId,
    estimatedMinutes: t.estimatedMinutes,
  }));
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(steps));
  } catch {
    // ignore storage errors
  }
}

export function readActivePlanQueue(): QueuedPlanStep[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedPlanStep[]) : [];
  } catch {
    return [];
  }
}

/**
 * Removes the just-completed card from the active daily plan queue and returns
 * the next queued step (if any).
 */
export function advanceActivePlanQueue(completedCardId?: string | null): QueuedPlanStep | null {
  const queue = readActivePlanQueue();
  if (queue.length === 0) return null;
  const remaining = completedCardId
    ? queue.filter((step) => step.cardId !== completedCardId)
    : queue.slice(1);
  try {
    if (remaining.length === 0) {
      window.localStorage.removeItem(QUEUE_KEY);
    } else {
      window.localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
    }
  } catch {
    // ignore storage errors
  }
  return remaining[0] ?? null;
}
