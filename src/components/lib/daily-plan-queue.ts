import type { CardType } from "@/core/contracts";
import { DEFAULT_DAILY_PLAN_MINUTES, type DailyPlanResult, type DailyPlanTask } from "@/core/scheduling";

const BUDGET_KEY = "bagu.daily_plan.budget_minutes.v1";
const QUEUE_KEY = "bagu.daily_plan.active_queue.v2";
const MAX_PLAN_STEPS = 80;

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
  day: string;
  budgetMinutes: number;
  completed: Pick<QueuedPlanStep, "id" | "estimatedMinutes">[];
  steps: QueuedPlanStep[];
  /** Plan-specific IDs to revalidate on undo, never launch targets while deferred. */
  heldStepIds?: string[];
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

function validStep(step: QueuedPlanStep): boolean {
  return !!step && typeof step.id === "string" && typeof step.cardId === "string" &&
    typeof step.cardTitle === "string" &&
    ["leetcode", "bagu", "syntax_drill", "ai_coding"].includes(step.cardType) &&
    (step.reviewItemId === undefined || typeof step.reviewItemId === "string") &&
    Number.isFinite(step.estimatedMinutes) && step.estimatedMinutes > 0;
}

export function readActivePlanState(storage?: StorageLike, date = new Date()): ActivePlanQueueState | null {
  const s = getStorage(storage);
  if (!s) return null;
  try {
    const raw = s.getItem(QUEUE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActivePlanQueueState> | null;
    if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length > MAX_PLAN_STEPS || !parsed.steps.every(validStep)) return null;
    const held = parsed.heldStepIds ?? [];
    if (!Array.isArray(held) || !held.every(id => typeof id === "string" && id.length > 0)) return null;
    const ids = [...parsed.steps.map(step => step.id), ...held];
    if (ids.length > MAX_PLAN_STEPS || new Set(ids).size !== ids.length) return null;
    const day = date.toDateString();
    const budgetMinutes = readSavedPlanBudget(storage);
    // Legacy entries only dated the completed state. Don't resume undated work on a later day.
    if ((parsed.day ?? parsed.completedDay) !== day) return null;
    if (parsed.budgetMinutes !== undefined && parsed.budgetMinutes !== budgetMinutes) return null;
    const completed = parsed.completed ?? [];
    if (!Array.isArray(completed) || !completed.every(step =>
      typeof step?.id === "string" && Number.isFinite(step.estimatedMinutes) && step.estimatedMinutes > 0
    )) return null;
    if (!parsed.steps.length && parsed.completedDay !== day && !(completed.length && held.length)) return null;
    return {
      day,
      budgetMinutes,
      completed,
      completedDay: parsed.completedDay,
      steps: parsed.steps,
      heldStepIds: held.length ? held : undefined,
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
    if (!state || (!state.steps.length && !state.completedDay && !state.heldStepIds?.length)) {
      s.removeItem(QUEUE_KEY);
    } else {
      s.setItem(QUEUE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage errors
  }
}

export function clearPlan(storage?: StorageLike) {
  writeActivePlanState(null, storage);
}

function queuedSteps(tasks: readonly DailyPlanTask[]): QueuedPlanStep[] {
  return tasks.map((t) => ({
    id: t.id,
    cardId: t.card.id,
    cardType: t.card.type,
    cardTitle: t.card.title,
    draftId: t.draftId,
    reviewItemId: t.reviewItemId,
    estimatedMinutes: t.estimatedMinutes,
  }));
}

export function resumePlanStepIds(state: ActivePlanQueueState) {
  return [...state.steps.map(step => step.id), ...(state.heldStepIds ?? [])];
}

export function preparePlanForUndo(deferred: readonly string[], storage?: StorageLike) {
  const state = readActivePlanState(storage);
  if (!state || state.completedDay || state.completed.length) return;
  if (!state.activeSessionId) return clearPlan(storage);

  // Rows deferred before launch weren't saved with the draft. Recheck them after current rows.
  const held = new Set(state.heldStepIds);
  for (const id of deferred) {
    if (state.steps.length + held.size >= MAX_PLAN_STEPS) break;
    if (id && !state.steps.some(step => step.id === id)) held.add(id);
  }
  if (held.size > (state.heldStepIds?.length ?? 0)) {
    writeActivePlanState({ ...state, heldStepIds: [...held] }, storage);
  }
}

/** Swaps may have spent time freed by a deferral. Keep the current rows ahead of restored ones. */
export function fitResumedPlan(plan: DailyPlanResult, state: ActivePlanQueueState): DailyPlanResult {
  if (!state.heldStepIds?.length) return plan;
  const held = new Set(state.heldStepIds);
  const completedMinutes = state.completed.reduce((sum, step) => sum + step.estimatedMinutes, 0);
  let totalEstimatedMinutes = plan.tasks.reduce((sum, task) => sum + (held.has(task.id) ? 0 : task.estimatedMinutes), 0);
  const tasks = plan.tasks.filter(task => {
    if (!held.has(task.id)) return true;
    if (completedMinutes + totalEstimatedMinutes + task.estimatedMinutes > state.budgetMinutes) return false;
    totalEstimatedMinutes += task.estimatedMinutes;
    return true;
  });
  const skipped = plan.tasks.length - tasks.length;
  return { ...plan, tasks, totalEstimatedMinutes, remainingCandidatesCount: plan.remainingCandidatesCount + skipped };
}

/** Synchronize changes to a launched queue without counting swapped or unavailable tasks as completed. */
export function updateRemainingPlan(tasks: readonly DailyPlanTask[], storage?: StorageLike) {
  const state = readActivePlanState(storage);
  if (!state || state.completedDay) return;
  const steps = queuedSteps(tasks);
  const deferred = readDeferred(new Date(), storage);
  // Keep an empty partial plan resumable even if its last exercise is no longer eligible.
  const held = resumePlanStepIds(state).filter(id =>
    !steps.some(step => step.id === id) && (!steps.length || deferred.includes(id)));
  // The same row can now point to a separate draft if the bound one is no longer eligible.
  const first = steps[0];
  const keepActive = first && first.id === state.activeStepId && first.draftId === state.activeSessionId;
  writeActivePlanState(steps.length || state.completed.length ? {
    ...state,
    steps,
    heldStepIds: held.length ? held : undefined,
    lastConsumedSessionId: steps.length ? state.lastConsumedSessionId : null,
    activeStepId: keepActive ? state.activeStepId : null,
    activeSessionId: keepActive ? state.activeSessionId : null,
  } : null, storage);
}

/** Bind only after the server has successfully opened a plan step. */
export function saveActivePlanSession(
  tasks: readonly DailyPlanTask[],
  launchedStepId: string,
  sessionId: string,
  storage?: StorageLike,
): void {
  const previous = readActivePlanState(storage);
  writeActivePlanState(
    {
      day: new Date().toDateString(),
      budgetMinutes: readSavedPlanBudget(storage),
      completed: previous?.steps.length ? previous.completed : [],
      heldStepIds: previous?.heldStepIds,
      steps: queuedSteps(tasks),
      activeStepId: launchedStepId,
      activeSessionId: sessionId,
      lastConsumedSessionId: null,
    },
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

  const current = state.steps.find(step => step.id === state.activeStepId);
  if (!current) return { isPlanSession: false, nextStep: null };
  const remaining = state.steps.filter((step) => step.id !== current.id);

  writeActivePlanState(
    {
      ...state,
      completed: [...state.completed, { id: current.id, estimatedMinutes: current.estimatedMinutes }],
      completedDay: remaining.length ? undefined : new Date().toDateString(),
      heldStepIds: remaining.length ? state.heldStepIds : undefined,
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

export function clearWorkspacePlan(storage?: StorageLike) {
  clearPlan(storage);
  try {
    getStorage(storage)?.removeItem(DEFER_KEY);
  } catch {
    // Storage may be unavailable even after a successful import.
  }
}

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
