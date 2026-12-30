"use client";
// @see doc/subsystems/web-arenas.md

import { useOrigin, rememberOrigin } from "../lib/practice-origin";
import { useLocale } from "../lib/i18n";
import React, { useRef, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Loader2, Target, TrendingUp } from "lucide-react";
import type { WeaknessItemRecord, WeaknessTransition } from "@/core/contracts";
import { apiPost } from "@/components/lib/api-client";
import { cardTypeRoute, formatIntervalDays, type CompletionSummary } from "@/components/lib/ui-types";
import { launchTargetedWeaknessCheck } from "@/components/lib/weakness-actions";
import {
  consumePlanStepForSession,
  readActivePlanState,
  markPlanStepLaunched,
  type QueuedPlanStep,
} from "@/components/lib/daily-plan-queue";
import { isActiveWeaknessStatus } from "@/components/lib/weakness-helpers";

export interface CompletionCardProps {
  completionSummary: CompletionSummary | null;
  sessionId?: string | null;
  weaknessTransitions?: WeaknessTransition[];
  weaknesses?: WeaknessItemRecord[];
  fallbackRoute?: string;
  fallbackLabel?: string;
}

export function CompletionCard({
  completionSummary,
  sessionId = null,
  weaknessTransitions = [],
  weaknesses = [],
  fallbackRoute = "/coding",
  fallbackLabel = "Browse Arenas",
}: CompletionCardProps) {
  const router = useRouter();
  const { origin, label } = useOrigin(sessionId);
  const zh = useLocale().locale === "zh";
  const pending = useRef(false);
  const [remaining, setRemaining] = useState(0);
  const [ready, setReady] = useState(false);
  const [busyAction, setBusyAction] = useState<"next" | "due" | "drill" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [planResult, setPlanResult] = useState<{ isPlanSession: boolean; nextStep: QueuedPlanStep | null }>({
    isPlanSession: false,
    nextStep: null,
  });

  useEffect(() => {
    pending.current = false;
    setPlanResult(consumePlanStepForSession(sessionId));
    setRemaining(readActivePlanState()?.steps.length ?? 0);
    setReady(true);
  }, [sessionId]);

  const { isPlanSession, nextStep: nextPlanStep } = planResult;
  const nextDue = completionSummary?.nextDue ?? null;
  const progress = completionSummary?.queueProgress ?? null;

  const surfacedWeaknessId =
    weaknessTransitions.find((t) => isActiveWeaknessStatus(t.nextStatus))?.weaknessId ??
    weaknesses.find((w) => isActiveWeaknessStatus(w.status))?.id ??
    null;

  const intervalLabel = (() => {
    if (!completionSummary || completionSummary.nextScheduledDays === null) {
      return "No FSRS write";
    }
    const nextLabel = formatIntervalDays(completionSummary.nextScheduledDays);
    if (completionSummary.priorReps === 0 || completionSummary.priorScheduledDays === null) {
      return `New → ${nextLabel}`;
    }
    return `${formatIntervalDays(completionSummary.priorScheduledDays)} → ${nextLabel}`;
  })();

  const nextTarget = isPlanSession
    ? nextPlanStep
      ? {
          cardId: nextPlanStep.cardId,
          cardType: nextPlanStep.cardType,
          reviewItemId: nextPlanStep.reviewItemId,
          title: nextPlanStep.cardTitle,
          buttonLabel: nextPlanStep.draftId ? "Continue next draft" : "Next in Daily Plan →",
          planStepId: nextPlanStep.id,
        }
      : null
    : nextDue && !origin && ready
      ? {
          cardId: nextDue.cardId,
          cardType: nextDue.cardType,
          reviewItemId: nextDue.reviewItemId,
          title: nextDue.targetType === "skill_task" ? nextDue.prompt : nextDue.cardTitle,
          buttonLabel: "Next Due Card →",
          planStepId: null,
        }
      : null;

  const handleNextDue = useCallback(async () => {
    if (!nextTarget || busyAction !== null || pending.current) return;
    if (nextTarget.planStepId && readActivePlanState()?.lastConsumedSessionId !== sessionId) {
      setPlanResult({ isPlanSession: false, nextStep: null });
      setError("The active plan changed. Return to Today for the latest plan.");
      return;
    }
    pending.current = true;
    setBusyAction("next");
    setError(null);
    try {
      const res = await apiPost<{ session: { id: string } }>("/api/sessions", {
        cardId: nextTarget.cardId,
        reuseDraft: Boolean(nextTarget.planStepId),
        reviewItemId: nextTarget.reviewItemId,
        mode: "practice",
      });
      if (nextTarget.planStepId) {
        markPlanStepLaunched(nextTarget.planStepId, res.session.id, undefined, sessionId);
        rememberOrigin(res.session.id, "/");
      }
      router.push(cardTypeRoute(nextTarget.cardType, res.session.id));
    } catch (err) {
      pending.current = false;
      setError(err instanceof Error ? err.message : "Failed to start next card");
      setBusyAction(null);
    }
  }, [busyAction, nextTarget, router, sessionId]);

  const handleLaunchGlobalDue = async () => {
    if (!nextDue || busyAction !== null) return;
    setBusyAction("due");
    setError(null);
    try {
      const res = await apiPost<{ session: { id: string } }>("/api/sessions", {
        cardId: nextDue.cardId,
        reuseDraft: true,
        reviewItemId: nextDue.reviewItemId,
        mode: "practice",
      });
      router.push(cardTypeRoute(nextDue.cardType, res.session.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start next due card");
      setBusyAction(null);
    }
  };

  const handleTargetedDrill = async () => {
    if (!surfacedWeaknessId || busyAction !== null) return;
    setBusyAction("drill");
    setError(null);
    try {
      const route = await launchTargetedWeaknessCheck(surfacedWeaknessId);
      router.push(route);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to launch targeted drill");
      setBusyAction(null);
    }
  };

  useEffect(() => {
    if (!nextTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        !target ||
        ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(target.tagName) ||
        target.isContentEditable ||
        target.closest(".cm-editor")
      ) {
        return;
      }
      e.preventDefault();
      void handleNextDue();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleNextDue, nextTarget]);

  const progressPercent =
    progress && progress.totalToday > 0
      ? Math.min(100, Math.round((progress.completedToday / progress.totalToday) * 100))
      : 100;

  return (
    <div className="rounded-xl border border-pass/40 bg-pass/5 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-pass">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="text-xs font-semibold">Session Complete</span>
        </div>
        {completionSummary?.rating ? (
          <span className="rounded border border-pass/35 bg-pass/10 px-2 py-0.5 font-mono text-xs uppercase text-pass">
            {completionSummary.rating}
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-border-subtle bg-canvas/80 px-2.5 py-2">
          <div className="flex items-center gap-1 font-mono text-xs uppercase tracking-wider text-fg-muted">
            <TrendingUp className="h-3 w-3 text-accent-cyan" />
            Interval
          </div>
          <div className="mt-0.5 font-mono text-xs font-semibold text-fg-primary">{intervalLabel}</div>
        </div>
        <div className="rounded-lg border border-border-subtle bg-canvas/80 px-2.5 py-2">
          <div className="font-mono text-xs uppercase tracking-wider text-fg-muted">Today&apos;s Queue</div>
          <div className="mt-0.5 font-mono text-xs font-semibold text-fg-primary">
            {progress
              ? progress.dueRemaining === 0
                ? `${progress.completedToday}/${progress.totalToday} · Clear`
                : `${progress.completedToday}/${progress.totalToday} done`
              : "—"}
          </div>
          {progress && progress.totalToday > 0 ? (
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-elevated">
              <div
                className="h-full rounded-full bg-pass transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          ) : null}
        </div>
      </div>

      {nextTarget ? (
        <div className="rounded-lg border border-border-subtle bg-canvas/70 px-2.5 py-2 text-xs text-fg-secondary">
          {isPlanSession && (
            <strong className="block mb-1 text-accent-hover">
              {zh ? "计划还剩 " + remaining + " 题" : remaining + " left in your plan"}
            </strong>
          )}
          {zh ? "下一题 " : "Up next · "}
          <span className="font-medium text-fg-primary">{nextTarget.title}</span>
        </div>
      ) : null}

      {error ? <p className="text-xs text-fail">{error}</p> : null}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        {nextTarget ? (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleNextDue()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-accent px-3 py-2 text-xs font-semibold text-white hover:bg-accent-bg-hover disabled:opacity-50 transition-colors"
          >
            {busyAction === "next" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ArrowRight className="h-3.5 w-3.5" />
            )}
            {nextTarget.buttonLabel}
            <span className="kbd ml-1 text-[9px] bg-white/15 border-white/25 text-white">↵</span>
          </button>
        ) : (
          <Link
            href={isPlanSession ? "/" : origin || fallbackRoute}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-accent px-3 py-2 text-xs font-semibold text-white hover:bg-accent-bg-hover transition-colors"
          >
            {isPlanSession
              ? zh
                ? "计划完成 · 返回今日"
                : "Daily Plan Complete · Back to Today"
              : origin
                ? label
                : fallbackLabel}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}

        {(isPlanSession || origin) && !nextPlanStep && nextDue ? (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleLaunchGlobalDue()}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-border-strong bg-elevated px-3 py-2 text-xs font-medium text-fg-primary hover:bg-hover disabled:opacity-50 transition-colors"
          >
            {busyAction === "due" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ArrowRight className="h-3.5 w-3.5" />
            )}
            Next Due Card
          </button>
        ) : null}

        {surfacedWeaknessId ? (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleTargetedDrill()}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-warn/45 bg-warn/10 px-3 py-2 text-xs font-medium text-warn hover:bg-warn/20 disabled:opacity-50 transition-colors"
          >
            {busyAction === "drill" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Target className="h-3.5 w-3.5" />
            )}
            3-min Targeted Drill →
          </button>
        ) : null}
      </div>
    </div>
  );
}
