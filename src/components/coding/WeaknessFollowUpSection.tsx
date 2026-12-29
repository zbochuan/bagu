"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Plus,
  Sparkles,
  Target,
} from "lucide-react";
import type {
  DebriefSummary,
  WeaknessItemRecord,
  WeaknessStatus,
} from "@/core/contracts";
import { WeaknessStatusBadge } from "@/components/ui/Badges";
import {
  WEAKNESS_PROGRESSION_STEPS,
  formatWeaknessStatusStep,
  isActiveWeaknessStatus,
  type EnrollableWeaknessCandidate,
} from "@/components/lib/weakness-helpers";
import {
  enrollWeaknessInQueue,
  launchTargetedWeaknessCheck,
} from "@/components/lib/weakness-actions";

interface WeaknessFollowUpSectionProps {
  isCompleted: boolean;
  debrief: DebriefSummary | null;
  weaknesses: WeaknessItemRecord[];
  enrollableItems: EnrollableWeaknessCandidate[];
  selectedSkillIds: ReadonlySet<string>;
  onToggleSkill: (skillId: string) => void;
  onWeaknessUpdated?: () => void;
}

function ProgressionStepper({
  previousStatus,
  nextStatus,
}: {
  previousStatus: WeaknessStatus | null;
  nextStatus: WeaknessStatus;
}) {
  const showProgression =
    previousStatus !== null &&
    previousStatus !== nextStatus &&
    (nextStatus === "improving" || nextStatus === "resolved");

  if (!showProgression) {
    return (
      <div className="flex items-center gap-1.5 font-mono text-[10px]">
        {previousStatus && previousStatus !== nextStatus ? (
          <>
            <span className="text-fg-muted">
              {formatWeaknessStatusStep(previousStatus)}
            </span>
            <ArrowRight className="h-3 w-3 text-fg-muted" />
          </>
        ) : null}
        <WeaknessStatusBadge status={nextStatus} />
      </div>
    );
  }

  const activeIdx = WEAKNESS_PROGRESSION_STEPS.indexOf(nextStatus);
  return (
    <div className="flex flex-wrap items-center gap-1 font-mono text-[10px]">
      {WEAKNESS_PROGRESSION_STEPS.map((step, idx) => {
        const reached = idx <= activeIdx;
        const isCurrent = idx === activeIdx;
        return (
          <React.Fragment key={step}>
            {idx > 0 ? (
              <ArrowRight
                className={`h-3 w-3 ${reached ? "text-pass" : "text-fg-muted/50"}`}
              />
            ) : null}
            <span
              className={`rounded border px-1.5 py-0.5 uppercase tracking-wider ${
                isCurrent
                  ? step === "resolved"
                    ? "border-pass/45 bg-pass/15 text-pass font-semibold"
                    : "border-info/45 bg-info/15 text-info font-semibold"
                  : reached
                    ? "border-pass/30 bg-pass/10 text-pass/80"
                    : "border-border-subtle bg-elevated text-fg-muted/60"
              }`}
            >
              {formatWeaknessStatusStep(step)}
            </span>
          </React.Fragment>
        );
      })}
    </div>
  );
}

export function WeaknessFollowUpSection({
  isCompleted,
  debrief,
  weaknesses,
  enrollableItems,
  selectedSkillIds,
  onToggleSkill,
  onWeaknessUpdated,
}: WeaknessFollowUpSectionProps) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [enrolledIds, setEnrolledIds] = useState<Record<string, string>>({});

  const transitions = debrief?.weaknessTransitions ?? [];
  const weaknessBySkill = new Map(weaknesses.map((w) => [w.skillId, w]));

  const handleEnroll = async (weaknessId: string) => {
    setBusyId(`enroll:${weaknessId}`);
    setActionError(null);
    try {
      const res = await enrollWeaknessInQueue(weaknessId);
      if (res.createdReviewItem) {
        setEnrolledIds((prev) => ({
          ...prev,
          [weaknessId]: res.createdReviewItem!.id,
        }));
      }
      onWeaknessUpdated?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to enroll targeted drill",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleLaunchCheck = async (weaknessId: string) => {
    setBusyId(`launch:${weaknessId}`);
    setActionError(null);
    try {
      const route = await launchTargetedWeaknessCheck(weaknessId);
      router.push(route);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to start targeted check",
      );
      setBusyId(null);
    }
  };

  if (isCompleted) {
    if (transitions.length === 0 && weaknesses.length === 0) return null;

    return (
      <div className="space-y-2.5">
        {transitions.length > 0 ? (
          <div className="rounded-lg border border-pass/30 bg-pass/5 p-3 space-y-2">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-pass">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Weakness Status Progression
            </div>
            <div className="space-y-2">
              {transitions.map((t) => {
                const w = weaknessBySkill.get(t.skillId);
                const active = isActiveWeaknessStatus(w?.status ?? t.nextStatus);
                return (
                  <div
                    key={t.weaknessId}
                    className="rounded border border-border-subtle bg-canvas/80 px-3 py-2 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-xs font-medium text-fg-primary">
                          {t.title}
                        </span>
                        <span className="ml-2 font-mono text-[10px] text-accent-cyan">
                          {t.skillId}
                        </span>
                      </div>
                      <ProgressionStepper
                        previousStatus={t.previousStatus}
                        nextStatus={t.nextStatus}
                      />
                    </div>
                    {t.enrolled && t.targetCardTitle ? (
                      <div className="text-[11px] text-fg-secondary">
                        Queued targeted{" "}
                        {t.targetCardType === "syntax_drill" ? "3-min drill" : "skill task"}:{" "}
                        <span className="font-medium text-fg-primary">
                          {t.targetCardTitle}
                        </span>
                      </div>
                    ) : null}
                    {active ? (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleLaunchCheck(t.weaknessId)}
                          className="inline-flex items-center gap-1 rounded border border-accent/40 bg-accent/15 px-2 py-1 text-[11px] font-medium text-accent-hover hover:bg-accent/25 disabled:opacity-50"
                        >
                          {busyId === `launch:${t.weaknessId}` ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Target className="h-3 w-3" />
                          )}
                          Targeted Check →
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {weaknesses.filter(
          (w) =>
            isActiveWeaknessStatus(w.status) &&
            !transitions.some((t) => t.weaknessId === w.id),
        ).length > 0 ? (
          <div className="rounded-lg border border-border-subtle bg-elevated/40 p-3 space-y-2">
            <div className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
              Related Weaknesses
            </div>
            {weaknesses
              .filter(
                (w) =>
                  isActiveWeaknessStatus(w.status) &&
                  !transitions.some((t) => t.weaknessId === w.id),
              )
              .map((w) => {
                const queued = Boolean(w.proposedReviewItemId || enrolledIds[w.id]);
                return (
                  <div
                    key={w.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-border-subtle bg-canvas/70 px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-medium text-fg-primary">
                          {w.title}
                        </span>
                        <WeaknessStatusBadge status={w.status} />
                      </div>
                      <div className="font-mono text-[10px] text-accent-cyan">
                        {w.skillId}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!queued ? (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleEnroll(w.id)}
                          className="inline-flex items-center gap-1 rounded border border-border-strong bg-elevated px-2 py-1 text-[11px] text-fg-primary hover:bg-hover disabled:opacity-50"
                        >
                          {busyId === `enroll:${w.id}` ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Plus className="h-3 w-3" />
                          )}
                          Add to 3m Queue
                        </button>
                      ) : (
                        <span className="rounded border border-pass/30 bg-pass/10 px-1.5 py-0.5 font-mono text-[10px] text-pass">
                          Queued
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => void handleLaunchCheck(w.id)}
                        className="inline-flex items-center gap-1 rounded border border-accent/40 bg-accent/15 px-2 py-1 text-[11px] font-medium text-accent-hover hover:bg-accent/25 disabled:opacity-50"
                      >
                        {busyId === `launch:${w.id}` ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Target className="h-3 w-3" />
                        )}
                        Targeted Check →
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        ) : null}

        {actionError ? (
          <p className="text-[11px] text-fail">{actionError}</p>
        ) : null}
      </div>
    );
  }

  if (enrollableItems.length === 0) return null;

  return (
    <div className="rounded-lg border border-warn/30 bg-warn/5 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-warn">
          <Sparkles className="h-3.5 w-3.5" />
          Enroll Weak Sub-Points (3-min Targeted Review)
        </div>
        <span className="font-mono text-[10px] text-fg-muted">
          {selectedSkillIds.size} selected
        </span>
      </div>
      <p className="text-[11px] text-fg-secondary leading-relaxed">
        Check weak sub-points to add an atomic review item to your Due Queue — you can
        practice them independently instead of forcing a full-card <span className="font-mono">Again</span>.
      </p>
      <div className="space-y-1.5">
        {enrollableItems.map((item) => {
          const checked = selectedSkillIds.has(item.skillId);
          return (
            <label
              key={item.skillId}
              className={`flex items-start gap-2.5 rounded border px-2.5 py-2 text-xs cursor-pointer transition-colors ${
                checked
                  ? "border-accent/50 bg-accent/10"
                  : "border-border-subtle bg-canvas/70 hover:border-border-strong"
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggleSkill(item.skillId)}
                className="mt-0.5 h-3.5 w-3.5 rounded border-border-strong accent-accent"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-medium text-fg-primary">{item.title}</span>
                  <div className="flex items-center gap-1.5">
                    {item.verdict ? (
                      <span className="rounded border border-warn/35 bg-warn/10 px-1 py-0.2 font-mono text-[9px] uppercase text-warn">
                        {item.verdict}
                      </span>
                    ) : null}
                    <span className="font-mono text-[10px] text-accent-cyan">
                      {item.skillId}
                    </span>
                  </div>
                </div>
                {item.prompt ? (
                  <p className="text-[11px] text-fg-muted">{item.prompt}</p>
                ) : null}
                <div className="font-mono text-[10px] text-fg-secondary">
                  {item.drillMatch
                    ? `Links 3-min syntax drill: ${item.drillMatch.title}`
                    : "Creates focused skill_task ReviewItem in your Due Queue"}
                </div>
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
}
