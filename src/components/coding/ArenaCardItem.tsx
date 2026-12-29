"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Circle,
  Loader2,
  Play,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { CardRecord } from "@/core/contracts";
import type { CardMasteryInfo } from "@/core/content/mastery";
import { formatHot100Topic, hot100 } from "@/core/hot100";
import { formatSkillLabel } from "@/components/coding/evidence-labels";
import { useLocale } from "@/components/lib/i18n";
import {
  cardTypeRoute,
  formatDomainLabel,
  formatStageLabel,
  type ActiveDraftSummary,
} from "@/components/lib/ui-types";
import { CardTypeBadge, DifficultyBadge } from "@/components/ui/Badges";

export function MasteryBadge({ info }: { info: CardMasteryInfo }) {
  switch (info.status) {
    case "weakness":
      return (
        <span
          className="inline-flex items-center gap-1 rounded-full border border-fail/40 bg-fail/10 px-2 py-0.5 font-mono text-xs font-medium text-fail"
          title={info.weaknessTitle ? `Active weakness: ${info.weaknessTitle}` : "Active weakness"}
        >
          <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
          Active Weakness
        </span>
      );
    case "draft":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-info/40 bg-info/10 px-2 py-0.5 font-mono text-xs font-medium text-info">
          <RotateCcw className="h-2.5 w-2.5 shrink-0" />
          Draft in Progress
        </span>
      );
    case "due":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-warn/40 bg-warn/10 px-2 py-0.5 font-mono text-xs font-medium text-warn">
          <CalendarClock className="h-2.5 w-2.5 shrink-0" />
          Due Today
        </span>
      );
    case "mastered": {
      const label = info.scheduledDays
        ? `Mastered · ${info.scheduledDays}d`
        : "Mastered";
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-pass/40 bg-pass/10 px-2 py-0.5 font-mono text-xs font-medium text-pass">
          <CheckCircle2 className="h-2.5 w-2.5 shrink-0" />
          {label}
        </span>
      );
    }
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-elevated px-2 py-0.5 font-mono text-xs text-fg-muted">
          <Circle className="h-2.5 w-2.5 shrink-0" />
          Unpracticed
        </span>
      );
  }
}

export interface ArenaCardItemProps {
  card: CardRecord;
  mastery: CardMasteryInfo;
  activeDraft?: ActiveDraftSummary;
  isPrimaryDraft?: boolean;
  launching: boolean;
  discarding?: boolean;
  onLaunch: (card: CardRecord) => void;
  onDiscardDraft?: (cardId: string, draft: ActiveDraftSummary) => void;
}

export function ArenaCardItem({
  card,
  mastery,
  activeDraft,
  isPrimaryDraft = true,
  launching,
  discarding = false,
  onLaunch,
  onDiscardDraft,
}: ArenaCardItemProps) {
  const { locale } = useLocale();
  const problem = hot100.get(card.id);

  return (
    <div
      className={`group flex flex-col justify-between rounded-xl border bg-surface p-4 transition-colors ${
        activeDraft
          ? "border-accent/45 hover:border-accent"
          : "border-border-subtle hover:border-border-strong"
      }`}
    >
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <CardTypeBadge type={card.type} />
            <DifficultyBadge difficulty={card.difficulty} />
            {activeDraft ? (
              <span className="rounded border border-accent/35 bg-accent/10 px-1.5 py-0.5 font-mono text-xs uppercase text-accent-hover whitespace-nowrap">
                Draft · {formatStageLabel(activeDraft.stage)}
                {activeDraft.count > 1 ? ` ×${activeDraft.count}` : ""}
              </span>
            ) : null}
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
          <p className="mt-0.5 text-xs text-fg-muted">
            {problem
              ? locale === "zh"
                ? problem.title
                : `LeetCode #${problem.number}`
              : formatDomainLabel(card.domain)}{" "}
            · {card.timeBudgetMin}m
          </p>
        </div>

        <div className="flex flex-wrap gap-1">
          {(problem ? [problem.topic] : card.skillIds.slice(0, 3)).map((sid) => (
            <span
              key={sid}
              className="rounded bg-elevated border border-border-subtle px-1.5 py-0.5 text-xs text-fg-secondary"
            >
              {problem ? formatHot100Topic(sid, locale) : formatSkillLabel(sid)}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-border-subtle space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs text-fg-muted truncate">
            {problem ? "Hot 100" : formatDomainLabel(card.domain)}
            {mastery.status === "weakness" && mastery.weaknessTitle
              ? ` · ${mastery.weaknessTitle}`
              : ""}
          </span>

          {activeDraft ? (
            <Link
              href={cardTypeRoute(card.type, activeDraft.sessionId)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                isPrimaryDraft
                  ? "bg-accent text-white hover:bg-accent-bg-hover"
                  : "border border-accent/40 bg-accent/15 text-accent-hover hover:bg-accent/25"
              }`}
            >
              <Play className="h-3 w-3" />
              Resume Draft
            </Link>
          ) : (
            <button
              type="button"
              disabled={launching}
              onClick={() => onLaunch(card)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-elevated border border-border-strong px-3 py-1.5 text-xs font-medium text-fg-primary hover:bg-accent hover:border-accent hover:text-white transition-colors disabled:opacity-50"
            >
              {launching ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Play className="h-3 w-3" />
              )}
              Start
            </button>
          )}
        </div>

        {activeDraft ? (
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={launching || discarding}
              onClick={() => onLaunch(card)}
              className="text-xs text-fg-secondary hover:text-fg-primary hover:underline disabled:opacity-50"
            >
              Start Fresh
            </button>
            {onDiscardDraft ? (
              <>
                <span className="text-border-strong">·</span>
                <button
                  type="button"
                  disabled={discarding || launching}
                  onClick={() => onDiscardDraft(card.id, activeDraft)}
                  className="inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fail disabled:opacity-50"
                >
                  {discarding ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Trash2 className="h-3 w-3" />
                  )}
                  Discard Draft
                </button>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
