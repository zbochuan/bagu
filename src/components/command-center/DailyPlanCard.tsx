"use client";

import React from "react";
import {
  Clock,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Sparkles,
} from "lucide-react";
import {
  DAILY_PLAN_PRESETS,
  type DailyPlanResult,
  type DailyPlanTask,
} from "@/core/scheduling";
import { CardTypeBadge, DifficultyBadge } from "@/components/ui/Badges";

export interface DailyPlanCardProps {
  plan: DailyPlanResult;
  budgetMinutes: number;
  hasActiveDraft: boolean;
  excludedCount: number;
  loading: boolean;
  launching: boolean;
  onSelectBudget: (minutes: number) => void;
  onSwapTask: (taskId: string) => void;
  onDeferTask: (taskId: string) => void;
  onResetExcluded: () => void;
  onStartPlan: (tasks: readonly DailyPlanTask[]) => void;
  onStartSingle: (task: DailyPlanTask) => void;
}

function reasonBadge(reason: DailyPlanTask["reason"]) {
  if (reason === "due") {
    return (
      <span className="rounded border border-accent-cyan/35 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-xs text-accent-cyan">
        Due review
      </span>
    );
  }
  if (reason === "weakness") {
    return (
      <span className="rounded border border-warn/35 bg-warn/10 px-1.5 py-0.5 font-mono text-xs text-warn">
        Weakness gap
      </span>
    );
  }
  return (
    <span className="rounded border border-border-strong bg-elevated px-1.5 py-0.5 font-mono text-xs text-fg-secondary">
      New card
    </span>
  );
}

export function DailyPlanCard({
  plan,
  budgetMinutes,
  hasActiveDraft,
  excludedCount,
  loading,
  launching,
  onSelectBudget,
  onSwapTask,
  onDeferTask,
  onResetExcluded,
  onStartPlan,
  onStartSingle,
}: DailyPlanCardProps) {
  return (
    <section className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent-cyan" />
            <h2 className="text-sm font-semibold text-fg-primary">
              Today&apos;s Plan
            </h2>
            <span className="inline-flex items-center gap-1 rounded border border-border-subtle bg-elevated px-2 py-0.5 font-mono text-xs text-fg-secondary">
              <Clock className="h-3 w-3 text-accent-cyan" />
              ~{plan.totalEstimatedMinutes}m / {budgetMinutes}m
            </span>
          </div>
          <p className="text-xs text-fg-muted">
            Prioritizes due reviews, then confirmed weaknesses, then interleaved new cards. No interview date required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-md border border-border-subtle bg-canvas p-0.5"
            role="group"
            aria-label="Available minutes today"
          >
            {DAILY_PLAN_PRESETS.map((mins) => {
              const active = budgetMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  aria-pressed={active}
                  disabled={loading}
                  onClick={() => onSelectBudget(mins)}
                  className={`rounded px-2.5 py-1 font-mono text-xs transition-colors ${
                    active
                      ? "bg-accent/20 text-accent-hover font-medium"
                      : "text-fg-muted hover:text-fg-primary"
                  }`}
                >
                  {mins}m
                </button>
              );
            })}
          </div>

          {excludedCount > 0 ? (
            <button
              type="button"
              onClick={onResetExcluded}
              className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-elevated px-2.5 py-1.5 text-xs text-fg-secondary hover:text-fg-primary"
              title="Restore deferred or swapped items for today"
            >
              <RotateCcw className="h-3 w-3" />
              Reset ({excludedCount})
            </button>
          ) : null}

          {plan.tasks.length > 0 ? (
            <button
              type="button"
              disabled={launching || loading}
              onClick={() => onStartPlan(plan.tasks)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50 transition-colors ${
                hasActiveDraft
                  ? "border border-border-strong bg-elevated text-fg-primary hover:bg-hover"
                  : "bg-accent text-white hover:bg-accent-bg-hover"
              }`}
            >
              {launching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              Start plan
            </button>
          ) : null}
        </div>
      </div>

      {plan.tasks.length === 0 ? (
        <div className="rounded-lg border border-border-subtle bg-elevated/40 px-4 py-5 text-xs text-fg-secondary">
          No tasks remaining in today&apos;s plan.{" "}
          {excludedCount > 0
            ? "Click Reset to bring back deferred items, or pick a card from the Library."
            : "Click Sync Content to load the practice pack."}
        </div>
      ) : (
        <ol className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-canvas/40 overflow-hidden">
          {plan.tasks.map((task, idx) => (
            <li
              key={task.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-hover/30 transition-colors"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border-strong bg-elevated font-mono text-xs text-fg-secondary">
                  {idx + 1}
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {reasonBadge(task.reason)}
                    <CardTypeBadge type={task.card.type} />
                    <DifficultyBadge difficulty={task.card.difficulty} />
                    <span className="font-mono text-xs text-fg-muted">
                      ~{task.estimatedMinutes}m
                    </span>
                  </div>
                  <div className="truncate text-sm font-medium text-fg-primary">
                    {task.card.title}
                  </div>
                  {task.subtitle ? (
                    <div className="truncate text-xs text-fg-muted">
                      {task.subtitle}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => onSwapTask(task.id)}
                  title="Swap for another task"
                  className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface px-2 py-1 text-xs text-fg-secondary hover:bg-hover hover:text-fg-primary disabled:opacity-50"
                >
                  <RefreshCw className="h-3 w-3" />
                  Swap
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => onDeferTask(task.id)}
                  title="Defer for today (keeps original FSRS due date)"
                  className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface px-2 py-1 text-xs text-fg-secondary hover:bg-hover hover:text-fg-primary disabled:opacity-50"
                >
                  <SkipForward className="h-3 w-3" />
                  Defer
                </button>
                <button
                  type="button"
                  disabled={launching}
                  onClick={() => onStartSingle(task)}
                  className="inline-flex items-center gap-1 rounded-md border border-border-strong bg-elevated px-2.5 py-1 text-xs font-medium text-fg-primary hover:border-accent hover:bg-accent hover:text-white disabled:opacity-50 transition-colors"
                >
                  <Play className="h-3 w-3" />
                  Start
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
