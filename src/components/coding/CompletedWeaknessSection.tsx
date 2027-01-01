"use client";

import React from "react";
import { ArrowRight, CheckCircle2, Loader2, Plus, Target } from "lucide-react";
import type {
  DebriefSummary,
  WeaknessItemRecord,
  WeaknessStatus,
} from "@/core/contracts";
import { WeaknessStatusBadge } from "@/components/ui/Badges";
import {
  WEAKNESS_PROGRESSION_STEPS,
  buildOutstandingProposals,
  formatWeaknessStatusStep,
  isActiveWeaknessStatus,
  type DrillMatchInfo,
} from "@/components/lib/weakness-helpers";
import type { EnrollProposalInput } from "@/components/lib/weakness-actions";

interface CompletedWeaknessSectionProps {
  debrief: DebriefSummary | null;
  weaknesses: WeaknessItemRecord[];
  drillMatches: Record<string, DrillMatchInfo>;
  knownSkillIds?: string[];
  busyId: string | null;
  enrolledIds: Record<string, string>;
  actionError: string | null;
  onEnroll: (weaknessId: string) => void;
  onLaunchCheck: (weaknessId: string) => void;
  onEnrollProposal: (proposal: EnrollProposalInput) => void;
  onLaunchProposal: (proposal: EnrollProposalInput) => void;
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
      <div className="flex items-center gap-1.5 font-mono text-xs">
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
    <div className="flex flex-wrap items-center gap-1 font-mono text-xs">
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

export function CompletedWeaknessSection({
  debrief,
  weaknesses,
  drillMatches,
  knownSkillIds,
  busyId,
  enrolledIds,
  actionError,
  onEnroll,
  onLaunchCheck,
  onEnrollProposal,
  onLaunchProposal,
}: CompletedWeaknessSectionProps) {
  const transitions = debrief?.weaknessTransitions ?? [];
  const weaknessBySkill = new Map(weaknesses.map((w) => [w.skillId, w]));
  const relatedWeaknesses = weaknesses.filter(
    (w) =>
      isActiveWeaknessStatus(w.status) &&
      !transitions.some((t) => t.weaknessId === w.id),
  );
  const outstandingProposals = buildOutstandingProposals({
    debrief,
    weaknesses,
    knownSkillIds,
  });

  if (
    transitions.length === 0 &&
    relatedWeaknesses.length === 0 &&
    outstandingProposals.length === 0
  ) {
    return null;
  }

  return (
    <div className="space-y-2.5">
      {transitions.length > 0 ? (
        <div className="rounded-lg border border-pass/30 bg-pass/5 p-3 space-y-2">
          <div className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-pass">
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
                      <span className="ml-2 font-mono text-xs text-accent-cyan">
                        {t.skillId}
                      </span>
                    </div>
                    <ProgressionStepper
                      previousStatus={t.previousStatus}
                      nextStatus={t.nextStatus}
                    />
                  </div>
                  {t.enrolled && t.targetCardTitle ? (
                    <div className="text-xs text-fg-secondary">
                      Queued targeted{" "}
                      {t.targetCardType === "syntax_drill" ? "exercise" : "skill task"}:{" "}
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
                        onClick={() => onLaunchCheck(t.weaknessId)}
                        className="inline-flex items-center gap-1 rounded border border-accent/40 bg-accent/15 px-2 py-1 text-xs font-medium text-accent-hover hover:bg-accent/25 disabled:opacity-50"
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

      {relatedWeaknesses.length > 0 ? (
        <div className="rounded-lg border border-border-subtle bg-elevated/40 p-3 space-y-2">
          <div className="font-mono text-xs uppercase tracking-wider text-fg-muted">
            Related Weaknesses
          </div>
          {relatedWeaknesses.map((w) => {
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
                  <div className="font-mono text-xs text-accent-cyan">
                    {w.skillId}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!queued ? (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => onEnroll(w.id)}
                      className="inline-flex items-center gap-1 rounded border border-border-strong bg-elevated px-2 py-1 text-xs text-fg-primary hover:bg-hover disabled:opacity-50"
                    >
                      {busyId === `enroll:${w.id}` ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Plus className="h-3 w-3" />
                      )}
                      {w.status === "proposed" ? "Confirm & queue" : "Add to review"}
                    </button>
                  ) : (
                    <span className="rounded border border-pass/30 bg-pass/10 px-1.5 py-0.5 font-mono text-xs text-pass">
                      Queued
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => onLaunchCheck(w.id)}
                    className="inline-flex items-center gap-1 rounded border border-accent/40 bg-accent/15 px-2 py-1 text-xs font-medium text-accent-hover hover:bg-accent/25 disabled:opacity-50"
                  >
                    {busyId === `launch:${w.id}` ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Target className="h-3 w-3" />
                    )}
                    {w.status === "proposed" ? "Confirm & practice →" : "Targeted Check →"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {outstandingProposals.length > 0 ? (
        <div className="rounded-lg border border-warn/30 bg-warn/5 p-3 space-y-2">
          <div className="font-mono text-xs uppercase tracking-wider text-warn">
            Suggested Follow-Ups (not yet queued)
          </div>
          {outstandingProposals.map((pw) => {
            const queued = Boolean(enrolledIds[pw.skillId]);
            const drillMatch = drillMatches[pw.skillId];
            const payload: EnrollProposalInput = {
              skillId: pw.skillId,
              title: pw.title,
              prompt: pw.prompt,
              successCondition: pw.successCondition,
              targetCardId: drillMatch?.cardId,
              sessionId: debrief?.sessionId,
              taskKey: pw.taskKey,
            };
            return (
              <div
                key={pw.skillId}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-border-subtle bg-canvas/70 px-2.5 py-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-medium text-fg-primary">
                      {pw.title}
                    </span>
                    <span className="font-mono text-xs text-accent-cyan">
                      {pw.skillId}
                    </span>
                  </div>
                  <p className="text-xs text-fg-muted">{pw.prompt}</p>
                  <div className="font-mono text-xs text-fg-secondary">
                    {drillMatch
                      ? `Linked exercise: ${drillMatch.title}`
                      : "Creates focused skill_task ReviewItem"}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!queued ? (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => onEnrollProposal(payload)}
                      className="inline-flex items-center gap-1 rounded border border-border-strong bg-elevated px-2 py-1 text-xs text-fg-primary hover:bg-hover disabled:opacity-50"
                    >
                      {busyId === `prop-enroll:${pw.skillId}` ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Plus className="h-3 w-3" />
                      )}
                      Confirm & queue
                    </button>
                  ) : (
                    <span className="rounded border border-pass/30 bg-pass/10 px-1.5 py-0.5 font-mono text-xs text-pass">
                      Queued
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => onLaunchProposal(payload)}
                    className="inline-flex items-center gap-1 rounded border border-accent/40 bg-accent/15 px-2 py-1 text-xs font-medium text-accent-hover hover:bg-accent/25 disabled:opacity-50"
                  >
                    {busyId === `prop-launch:${pw.skillId}` ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Target className="h-3 w-3" />
                    )}
                    Confirm & practice →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {actionError ? <p className="text-xs text-fail">{actionError}</p> : null}
    </div>
  );
}
