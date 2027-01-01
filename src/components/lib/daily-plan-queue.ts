import type { CardType } from "@/core/contracts";
import { DEFAULT_DAILY_PLAN_MINUTES, type DailyPlanTask } from "@/core/scheduling";

const BUDGET_KEY = "bagu.daily_plan.budget_minutes.v1";
const QUEUE_KEY = "bagu.daily_plan.active_queue.v2";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface QueuedPlanStep {
  id: string;
  cardId: string;
  cardType: CardType;
  cardTitle: string;
  draftId?: string;
  reviewItemId?: string;
  estimatedMinutes: number;
}

export interface ActivePlanQueueState {
  steps: QueuedPlanStep[];
  activeStepId: string | null;
  activeSessionId: string | null;
  lastConsumedSessionId: string | null;
  completedDay?: string;
}

function getStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readSavedPlanBudget(storage?: StorageLike): number {
  const s = getStorage(storage);
  if (!s) return DEFAULT_DAILY_PLAN_MINUTES;
  try {
    const raw = s.getItem(BUDGET_KEY);
    if (!raw) return DEFAULT_DAILY_PLAN_MINUTES;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) && n >= 5 && n <= 240 ? n : DEFAULT_DAILY_PLAN_MINUTES;
  } catch {
    return DEFAULT_DAILY_PLAN_MINUTES;
  }
}

export function savePlanBudget(minutes: number, storage?: StorageLike): void {
  const s = getStorage(storage);
  if (!s) return;
  try {
    s.setItem(BUDGET_KEY, String(minutes));
  } catch {
    // ignore storage errors
  }
}

export function readActivePlanState(storage?: StorageLike): ActivePlanQueueState | null {
  const s = getStorage(storage);
  if (!s) return null;
  try {
    const raw = s.getItem(QUEUE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActivePlanQueueState> | null;
    if (!parsed || !Array.isArray(parsed.steps)) return null;
    return {
      completedDay: parsed.completedDay,
      steps: parsed.steps as QueuedPlanStep[],
      activeStepId: typeof parsed.activeStepId === "string" ? parsed.activeStepId : null,
      activeSessionId: typeof parsed.activeSessionId === "string" ? parsed.activeSessionId : null,
      lastConsumedSessionId:
        typeof parsed.lastConsumedSessionId === "string" ? parsed.lastConsumedSessionId : null,
    };
  } catch {
    return null;
  }
}

function writeActivePlanState(state: ActivePlanQueueState | null, storage?: StorageLike): void {
  const s = getStorage(storage);
  if (!s) return;
  try {
    if (!state || (state.steps.length === 0 && !state.lastConsumedSessionId)) {
      s.removeItem(QUEUE_KEY);
    } else {
      s.setItem(QUEUE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Saves the launched Daily Plan queue bound to the specific step and server session ID.
 */
export function saveActivePlanSession(
  tasks: readonly DailyPlanTask[],
  launchedStepId: string,
  sessionId: string,
  storage?: StorageLike,
): void {
  const steps: QueuedPlanStep[] = tasks.map((t) => ({
    id: t.id,
    cardId: t.card.id,
    cardType: t.card.type,
    cardTitle: t.card.title,
    draftId: t.draftId,
    reviewItemId: t.reviewItemId,
    estimatedMinutes: t.estimatedMinutes,
  }));
  writeActivePlanState(
    { steps, activeStepId: launchedStepId, activeSessionId: sessionId, lastConsumedSessionId: null },
    storage,
  );
}

/**
 * Binds the next step launched from CompletionCard to its returned session ID.
 */
export function markPlanStepLaunched(
  stepId: string,
  sessionId: string,
  storage?: StorageLike,
  previousSessionId?: string | null,
): void {
  const current = readActivePlanState(storage);
  if (
    !current ||
    current.steps[0]?.id !== stepId ||
    current.activeSessionId ||
    (previousSessionId && current.lastConsumedSessionId !== previousSessionId)
  )
    return;
  writeActivePlanState(
    {
      ...current,
      activeStepId: stepId,
      activeSessionId: sessionId,
      lastConsumedSessionId: null,
    },
    storage,
  );
}

/**
 * Consumes ONLY the active plan step matching `completedSessionId`.
 * Unrelated sessions (e.g., History views) leave the queue untouched.
 * Re-mounting on the same just-consumed session is idempotent.
 */
export function consumePlanStepForSession(
  completedSessionId?: string | null,
  storage?: StorageLike,
): { isPlanSession: boolean; nextStep: QueuedPlanStep | null } {
  if (!completedSessionId) return { isPlanSession: false, nextStep: null };
  const state = readActivePlanState(storage);
  if (!state) return { isPlanSession: false, nextStep: null };

  if (state.lastConsumedSessionId === completedSessionId) {
    return { isPlanSession: true, nextStep: state.steps[0] ?? null };
  }

  if (state.activeSessionId !== completedSessionId) {
    return { isPlanSession: false, nextStep: null };
  }

  const remaining = state.activeStepId
    ? state.steps.filter((step) => step.id !== state.activeStepId)
    : state.steps.slice(1);

  writeActivePlanState(
    {
      completedDay: remaining.length ? undefined : new Date().toDateString(),
      steps: remaining,
      activeStepId: null,
      activeSessionId: null,
      lastConsumedSessionId: completedSessionId,
    },
    storage,
  );
  return { isPlanSession: true, nextStep: remaining[0] ?? null };
}

const DEFER_KEY = "bagu.daily_plan.deferred.v1";

export function readDeferred(date = new Date(), storage?: StorageLike): string[] {
  try {
    const saved = JSON.parse(getStorage(storage)?.getItem(DEFER_KEY) ?? "null");
    return saved?.day === date.toDateString() && Array.isArray(saved.ids)
      ? saved.ids.filter((id: unknown) => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

export function saveDeferred(ids: string[], date = new Date(), storage?: StorageLike) {
  try {
    const target = getStorage(storage);
    if (!target) return false;
    target.setItem(DEFER_KEY, JSON.stringify({ day: date.toDateString(), ids }));
    return true;
  } catch {
    return false;
  }
}
