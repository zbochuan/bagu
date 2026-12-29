"use client";

import React from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Circle,
  Loader2,
  Play,
  RotateCcw,
} from "lucide-react";
import type { CardRecord } from "@/core/contracts";
import type { CardMasteryInfo } from "@/core/content/mastery";
import { hot100 } from "@/core/hot100";
import { formatSkillLabel } from "@/components/coding/evidence-labels";
import { CardTypeBadge, DifficultyBadge } from "@/components/ui/Badges";

export function MasteryBadge({ info }: { info: CardMasteryInfo }) {
  switch (info.status) {
    case "weakness":
      return (
        <span
          className="inline-flex items-center gap-1 rounded-full border border-fail/40 bg-fail/10 px-2 py-0.5 font-mono text-[10px] font-medium text-fail"
          title={info.weaknessTitle ? `Active weakness: ${info.weaknessTitle}` : "Active weakness"}
        >
          <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
          Active Weakness
        </span>
      );
    case "draft":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-info/40 bg-info/10 px-2 py-0.5 font-mono text-[10px] font-medium text-info">
          <RotateCcw className="h-2.5 w-2.5 shrink-0" />
          Draft in Progress
        </span>
      );
    case "due":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-warn/40 bg-warn/10 px-2 py-0.5 font-mono text-[10px] font-medium text-warn">
          <CalendarClock className="h-2.5 w-2.5 shrink-0" />
          Due Today
        </span>
      );
    case "mastered": {
      const label = info.scheduledDays
        ? `Mastered · ${info.scheduledDays}d`
        : "Mastered";
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-pass/40 bg-pass/10 px-2 py-0.5 font-mono text-[10px] font-medium text-pass">
          <CheckCircle2 className="h-2.5 w-2.5 shrink-0" />
          {label}
        </span>
      );
    }
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-elevated px-2 py-0.5 font-mono text-[10px] text-fg-muted">
          <Circle className="h-2.5 w-2.5 shrink-0" />
          Unpracticed
        </span>
      );
  }
}

export interface ArenaCardItemProps {
  card: CardRecord;
  mastery: CardMasteryInfo;
  launching: boolean;
  onLaunch: (card: CardRecord) => void;
  onResumeDraft?: (card: CardRecord, sessionId: string) => void;
}

export function ArenaCardItem({
  card,
  mastery,
  launching,
  onLaunch,
  onResumeDraft,
}: ArenaCardItemProps) {
  const problem = hot100.get(card.id);
  const canResume = Boolean(mastery.activeSessionId && onResumeDraft);

  return (
    <div className="group flex flex-col justify-between rounded-xl border border-border-subtle bg-surface p-4 hover:border-border-strong transition-colors">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <CardTypeBadge type={card.type} />
            <DifficultyBadge difficulty={card.difficulty} />
          </div>
          <MasteryBadge info={mastery} />
        </div>

        <div>
          <h3 className="text-sm font-semibold text-fg-primary group-hover:text-accent-hover transition-colors">
            {problem ? (
              <span className="font-mono text-accent-cyan">#{problem.number} </span>
            ) : null}
            {card.title}
          </h3>
          <p className="mt-0.5 text-[11px] text-fg-muted">
            {problem ? problem.title : card.domain} · {card.timeBudgetMin}m
          </p>
        </div>

        <div className="flex flex-wrap gap-1">
          {(problem ? [problem.topic] : card.skillIds.slice(0, 3)).map((sid) => (
            <span
              key={sid}
              className="rounded bg-elevated border border-border-subtle px-1.5 py-0.5 text-[10px] text-fg-secondary"
            >
              {problem ? sid : formatSkillLabel(sid)}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-border-subtle flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] text-fg-muted truncate">
          {problem ? "Hot 100" : card.domain}
          {mastery.status === "weakness" && mastery.weaknessTitle
            ? ` · ${mastery.weaknessTitle}`
            : ""}
        </span>

        <button
          type="button"
          disabled={launching}
          onClick={() =>
            canResume
              ? onResumeDraft!(card, mastery.activeSessionId!)
              : onLaunch(card)
          }
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-elevated border border-border-strong px-3 py-1.5 text-xs font-medium text-fg-primary hover:bg-accent hover:border-accent hover:text-white transition-colors disabled:opacity-50"
        >
          {launching ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : canResume ? (
            <RotateCcw className="h-3 w-3" />
          ) : (
            <Play className="h-3 w-3" />
          )}
          {canResume ? "Resume" : "Start"}
        </button>
      </div>
    </div>
  );
}
