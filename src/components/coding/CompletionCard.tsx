"use client";
// @see doc/subsystems/web-arenas.md

import { useOrigin, rememberOrigin } from "../lib/practice-origin";
import { useLocale } from "../lib/i18n";
import React, { useRef, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BookmarkCheck, Loader2, Target, TrendingUp } from "lucide-react";
import type { WeaknessItemRecord, WeaknessTransition } from "@/core/contracts";
import { apiPost } from "@/components/lib/api-client";
import { cardTypeRoute, formatReviewInterval, type CompletionSummary } from "@/components/lib/ui-types";
import { launchTargetedWeaknessCheck } from "@/components/lib/weakness-actions";
import { useLaunchScope } from "@/components/lib/useLaunchScope";
import {
  consumePlanStepForSession,
  readActivePlanState,
  markPlanStepLaunched,
  type ActivePlanQueueState,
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
  const beginLaunch = useLaunchScope(sessionId ?? undefined);
  const root = useRef<HTMLDivElement>(null);
  const [queue, setQueue] = useState<ActivePlanQueueState | null>(null);
  const [ready, setReady] = useState(false);
  const [busyAction, setBusyAction] = useState<"next" | "due" | "drill" | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    pending.current = false;
    setBusyAction(null);
    setError(null);
    const { isPlanSession } = consumePlanStepForSession(sessionId);
    setQueue(isPlanSession ? readActivePlanState() : null);
    setReady(true);
  }, [sessionId]);

  const isPlanSession = !!queue;
  const nextPlanStep = queue?.steps[0];
  const remaining = queue?.steps.length ?? 0;
  const completed = queue?.completed.length ?? 0;
  const minutesLeft = queue?.steps.reduce((sum, task) => sum + task.estimatedMinutes, 0);
  const nextDue = completionSummary?.nextDue ?? null;
  const progress = completionSummary?.queueProgress ?? null;

  const transition = weaknessTransitions.find(t => isActiveWeaknessStatus(t.nextStatus));
  const weakness = weaknesses.find(w => isActiveWeaknessStatus(w.status));
  const surfacedWeaknessId = transition?.weaknessId ?? weakness?.id;
  const needsConfirmation = (transition?.nextStatus ?? weakness?.status) === "proposed";

  const intervalLabel = (() => {
    if (!completionSummary || completionSummary.nextScheduledDays === null) {
      return zh ? "未更新排期" : "Schedule unchanged";
    }
    const { nextScheduledDays, nextIntervalSeconds, priorScheduledDays, priorIntervalSeconds, priorReps } = completionSummary;
    const nextLabel = formatReviewInterval(nextScheduledDays, nextIntervalSeconds);
    if (priorReps === 0) return `${zh ? "新题" : "New"} → ${nextLabel}`;
    if (priorScheduledDays === null) return nextLabel;
    return `${formatReviewInterval(priorScheduledDays, priorIntervalSeconds)} → ${nextLabel}`;
  })();

  const nextTarget = isPlanSession
    ? nextPlanStep
      ? {
          cardId: nextPlanStep.cardId,
          cardType: nextPlanStep.cardType,
          reviewItemId: nextPlanStep.reviewItemId,
          title: nextPlanStep.cardTitle,
          buttonLabel: nextPlanStep.draftId
            ? zh ? "继续下一份草稿" : "Continue next draft"
            : zh ? "计划下一题" : "Next in Daily Plan",
          planStepId: nextPlanStep.id,
        }
      : null
    : nextDue && (!origin || origin === "/review") && ready
      ? {
          cardId: nextDue.cardId,
          cardType: nextDue.cardType,
          reviewItemId: nextDue.reviewItemId,
          title: nextDue.targetType === "skill_task" ? nextDue.prompt : nextDue.cardTitle,
          buttonLabel: zh ? "复习下一题" : "Next Due Card",
          planStepId: null,
        }
      : null;

  const handleNextDue = useCallback(async () => {
    if (!nextTarget || busyAction !== null || pending.current) return;
    const latest = readActivePlanState();
    if (nextTarget.planStepId && (latest?.lastConsumedSessionId !== sessionId ||
        latest?.steps[0]?.id !== nextTarget.planStepId)) {
      setQueue(null);
      setError(zh ? "计划已变更，请返回今日查看。" : "The active plan changed. Return to Today for the latest plan.");
      return;
    }
    const isCurrent = beginLaunch();
    pending.current = true;
    setBusyAction("next");
    setError(null);
    try {
      const res = await apiPost<{ session: { id: string } }>("/api/sessions", {
        cardId: nextTarget.cardId,
        reuseDraft: true,
        reviewItemId: nextTarget.reviewItemId,
        mode: "practice",
      });
      if (!isCurrent()) return;
      if (nextTarget.planStepId) {
        markPlanStepLaunched(nextTarget.planStepId, res.session.id, undefined, sessionId);
      }
      rememberOrigin(res.session.id, nextTarget.planStepId ? "/" : "/review");
      router.push(cardTypeRoute(nextTarget.cardType, res.session.id));
    } catch (err) {
      if (!isCurrent()) return;
      pending.current = false;
      setError(err instanceof Error ? err.message : "Failed to start next card");
      setBusyAction(null);
    }
  }, [beginLaunch, busyAction, nextTarget, router, sessionId, zh]);

  const handleLaunchGlobalDue = async () => {
    if (!nextDue || busyAction !== null || pending.current) return;
    const isCurrent = beginLaunch();
    pending.current = true;
    setBusyAction("due");
    setError(null);
    try {
      const res = await apiPost<{ session: { id: string } }>("/api/sessions", {
        cardId: nextDue.cardId,
        reuseDraft: true,
        reviewItemId: nextDue.reviewItemId,
        mode: "practice",
      });
      if (!isCurrent()) return;
      rememberOrigin(res.session.id, "/review");
      router.push(cardTypeRoute(nextDue.cardType, res.session.id));
    } catch (err) {
      if (!isCurrent()) return;
      pending.current = false;
      setError(err instanceof Error ? err.message : "Failed to start next due card");
      setBusyAction(null);
    }
  };

  const handleTargetedDrill = async () => {
    if (!surfacedWeaknessId || busyAction !== null || pending.current) return;
    const isCurrent = beginLaunch();
    pending.current = true;
    setBusyAction("drill");
    setError(null);
    try {
      const route = await launchTargetedWeaknessCheck(surfacedWeaknessId, origin || "/review", isCurrent);
      if (isCurrent()) router.push(route);
    } catch (err) {
      if (!isCurrent()) return;
      pending.current = false;
      setError(err instanceof Error ? err.message : "Failed to launch targeted drill");
      setBusyAction(null);
    }
  };

  useEffect(() => {
    if (!nextTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.key !== "Enter" || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!root.current?.getClientRects().length || root.current.closest("[inert]") ||
          document.querySelector("dialog[open]")) return;
      const target = e.target as HTMLElement | null;
      if (
        !target ||
        target.closest("input, textarea, select, button, a, summary, [role=dialog]") ||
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

  return (
    <div ref={root} className="rounded-xl border border-border-subtle bg-surface p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-fg-primary">
          <BookmarkCheck className="h-4 w-4 shrink-0" />
          <span className="text-xs font-semibold">{zh ? "练习已保存" : "Session saved"}</span>
        </div>
        {completionSummary?.rating ? (
          <span className={`rounded border px-2 py-0.5 font-mono text-xs uppercase ${
            ["again", "hard"].includes(completionSummary.rating)
              ? "border-warn/35 bg-warn/10 text-warn"
              : "border-pass/35 bg-pass/10 text-pass"
          }`}>
            {completionSummary.rating}
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-border-subtle bg-canvas/80 px-2.5 py-2">
          <div className="flex items-center gap-1 font-mono text-xs uppercase tracking-wider text-fg-muted">
            <TrendingUp className="h-3 w-3 text-accent-cyan" />
            {zh ? "复习间隔" : "Interval"}
          </div>
          <div className="mt-0.5 font-mono text-xs font-semibold text-fg-primary">{intervalLabel}</div>
        </div>
        <div className="rounded-lg border border-border-subtle bg-canvas/80 px-2.5 py-2">
          <div className="font-mono text-xs uppercase tracking-wider text-fg-muted">
            {isPlanSession ? (zh ? "今日计划" : "Daily plan") : (zh ? "待复习" : "Reviews due")}
          </div>
          <div className="mt-0.5 font-mono text-xs font-semibold text-fg-primary">
            {isPlanSession ? `${completed}/${completed + remaining} ${zh ? "已完成" : "done"}` : progress?.dueRemaining ?? "—"}
          </div>
          {isPlanSession && progress ? (
            <Link href="/review#due" className="text-xs text-accent-hover">
              {progress.dueRemaining} {zh ? "项待复习" : progress.dueRemaining === 1 ? "review due" : "reviews due"}
            </Link>
          ) : null}
        </div>
      </div>

      {nextTarget ? (
        <div className="rounded-lg border border-border-subtle bg-canvas/70 px-2.5 py-2 text-xs text-fg-secondary">
          {isPlanSession && (
            <strong className="block mb-1 text-accent-hover">
              {zh ? "计划还剩 " + remaining + " 题" : remaining + " left in your plan"}
              {zh ? ` · 约 ${minutesLeft} 分钟` : ` · ~${minutesLeft} min`}
            </strong>
          )}
          {zh ? "下一题 " : "Up next · "}
          <span className="font-medium text-fg-primary">{nextTarget.title}</span>
        </div>
      ) : null}

      {error ? <p role="alert" className="text-xs text-fail">{error}</p> : null}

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

        {nextTarget && (isPlanSession || origin) && (
          <Link href={isPlanSession ? "/" : origin} className="text-xs text-accent-hover">
            {isPlanSession ? (zh ? "返回今日" : "Back to Today") : label}
          </Link>
        )}
        {(isPlanSession || origin) && !nextTarget && nextDue ? (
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
            {zh ? "复习下一题" : "Next Due Card"}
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
            {needsConfirmation
              ? zh ? "确认并练习" : "Confirm & practice"
              : zh ? "练习薄弱点" : "Practice weak point"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
