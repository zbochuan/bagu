"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import type {
  DebriefSummary,
  SessionMode,
  WeaknessItemRecord,
} from "@/core/contracts";
import type {
  DrillMatchInfo,
  EnrollableWeaknessCandidate,
} from "@/components/lib/weakness-helpers";
import {
  enrollSkillProposalInQueue,
  enrollWeaknessInQueue,
  launchTargetedProposalCheck,
  launchTargetedWeaknessCheck,
  type EnrollProposalInput,
} from "@/components/lib/weakness-actions";
import { CompletedWeaknessSection } from "./CompletedWeaknessSection";

interface WeaknessFollowUpSectionProps {
  mode: SessionMode;
  isCompleted: boolean;
  debrief: DebriefSummary | null;
  weaknesses: WeaknessItemRecord[];
  drillMatches: Record<string, DrillMatchInfo>;
  knownSkillIds?: string[];
  enrollableItems: EnrollableWeaknessCandidate[];
  dismissedSkillIds: string[];
  unknownSkillIds: string[];
  selectedSkillIds: ReadonlySet<string>;
  onToggleSkill: (skillId: string) => void;
  onWeaknessUpdated?: () => void;
}

export function WeaknessFollowUpSection({
  mode,
  isCompleted,
  debrief,
  weaknesses,
  drillMatches,
  knownSkillIds,
  enrollableItems,
  dismissedSkillIds,
  unknownSkillIds,
  selectedSkillIds,
  onToggleSkill,
  onWeaknessUpdated,
}: WeaknessFollowUpSectionProps) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [enrolledIds, setEnrolledIds] = useState<Record<string, string>>({});

  const runEnroll = async (key: string, fn: () => Promise<{ createdReviewItem: { id: string } | null }>, busyKey: string) => {
    setBusyId(busyKey);
    setActionError(null);
    try {
      const res = await fn();
      if (res.createdReviewItem) {
        setEnrolledIds((prev) => ({ ...prev, [key]: res.createdReviewItem!.id }));
      }
      onWeaknessUpdated?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to enroll targeted drill");
    } finally {
      setBusyId(null);
    }
  };

  const runLaunch = async (fn: () => Promise<string>, busyKey: string) => {
    setBusyId(busyKey);
    setActionError(null);
    try {
      router.push(await fn());
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to start targeted check");
      setBusyId(null);
    }
  };

  if (isCompleted) {
    return (
      <CompletedWeaknessSection
        debrief={debrief}
        weaknesses={weaknesses}
        drillMatches={drillMatches}
        knownSkillIds={knownSkillIds}
        busyId={busyId}
        enrolledIds={enrolledIds}
        actionError={actionError}
        onEnroll={(id) => void runEnroll(id, () => enrollWeaknessInQueue(id), `enroll:${id}`)}
        onLaunchCheck={(id) => void runLaunch(() => launchTargetedWeaknessCheck(id), `launch:${id}`)}
        onEnrollProposal={(p: EnrollProposalInput) =>
          void runEnroll(p.skillId, () => enrollSkillProposalInQueue(p), `prop-enroll:${p.skillId}`)
        }
        onLaunchProposal={(p: EnrollProposalInput) =>
          void runLaunch(() => launchTargetedProposalCheck(p), `prop-launch:${p.skillId}`)
        }
      />
    );
  }

  if (
    enrollableItems.length === 0 &&
    dismissedSkillIds.length === 0 &&
    unknownSkillIds.length === 0
  ) {
    return null;
  }

  const isLearning = mode === "learning";

  return (
    <div className="rounded-lg border border-warn/30 bg-warn/5 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-warn">
          <Sparkles className="h-3.5 w-3.5" />
          {isLearning
            ? "Suggested Weak Sub-Points (queue after finishing)"
            : "Enroll Weak Sub-Points (3-min Targeted Review)"}
        </div>
        {!isLearning ? (
          <span className="font-mono text-[10px] text-fg-muted">
            {selectedSkillIds.size} selected
          </span>
        ) : null}
      </div>
      <p className="text-[11px] text-fg-secondary leading-relaxed">
        {isLearning
          ? "Learning mode does not schedule FSRS review items during completion. Finish this session first to add targeted drills separately."
          : <>Check weak sub-points to add an atomic review item to your Due Queue — you can practice them independently instead of forcing a full-card <span className="font-mono">Again</span>.</>}
      </p>
      <div className="space-y-1.5">
        {enrollableItems.map((item) => {
          const checked = selectedSkillIds.has(item.skillId);
          return isLearning ? (
            <div
              key={item.skillId}
              className="rounded border border-border-subtle bg-canvas/70 px-2.5 py-2 text-xs space-y-0.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-medium text-fg-primary">{item.title}</span>
                <span className="font-mono text-[10px] text-accent-cyan">{item.skillId}</span>
              </div>
              {item.prompt ? <p className="text-[11px] text-fg-muted">{item.prompt}</p> : null}
            </div>
          ) : (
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
      {dismissedSkillIds.length > 0 ? (
        <p className="text-[10px] text-fg-muted">
          Skipped dismissed skill(s):{" "}
          <span className="font-mono">{dismissedSkillIds.join(", ")}</span> (previously
          dismissed in History).
        </p>
      ) : null}
      {unknownSkillIds.length > 0 ? (
        <p className="text-[10px] text-warn">
          Ignored unknown skill suggestion(s):{" "}
          <span className="font-mono">{unknownSkillIds.join(", ")}</span> (not in skill
          catalog).
        </p>
      ) : null}
    </div>
  );
}
