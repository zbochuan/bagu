"use client";

import React from "react";
import type { TopicGroupSummary } from "@/core/content/mastery";
import { formatHot100Topic } from "@/core/hot100";
import { useLocale } from "@/components/lib/i18n";
import { AlertTriangle, Clock } from "lucide-react";

export interface TopicRoadmapProps {
  groups: TopicGroupSummary[];
  selectedTopicKey: string;
  onSelectTopic: (topicKey: string) => void;
  title?: string;
}

export function TopicRoadmap({
  groups,
  selectedTopicKey,
  onSelectTopic,
  title = "Topic Roadmap",
}: TopicRoadmapProps) {
  const { locale } = useLocale();
  if (groups.length === 0) return null;

  const totalCards = groups.reduce((sum, g) => sum + g.cardCount, 0);
  const totalMastered = groups.reduce((sum, g) => sum + g.masteredCount, 0);
  const overallPct = totalCards > 0 ? Math.round((totalMastered / totalCards) * 100) : 0;

  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <h2 className="font-semibold text-fg-primary">{title}</h2>
          <span className="font-mono text-fg-muted">
            {totalMastered}/{totalCards} mastered ({overallPct}%)
          </span>
        </div>
        {selectedTopicKey ? (
          <button
            type="button"
            onClick={() => onSelectTopic("")}
            className="text-accent-cyan hover:underline"
          >
            Show all topics
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
        {groups.map((group) => {
          const active = selectedTopicKey === group.key;
          const pct =
            group.cardCount > 0
              ? Math.round((group.masteredCount / group.cardCount) * 100)
              : 0;
          return (
            <button
              key={group.key}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectTopic(active ? "" : group.key)}
              className={`text-left rounded-lg border px-3 py-2.5 transition-colors space-y-2 ${
                active
                  ? "border-accent bg-accent/10"
                  : "border-border-subtle bg-surface hover:border-border-strong hover:bg-hover"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-fg-primary leading-tight">
                  {formatHot100Topic(group.label, locale)}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-fg-secondary">
                  {group.masteredCount}/{group.cardCount}
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                <div
                  className="h-full rounded-full bg-pass transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-fg-muted">
                <span className="inline-flex items-center gap-0.5">
                  <Clock className="h-2.5 w-2.5" />
                  {group.totalMinutes}m
                </span>
                {group.weaknessCount > 0 ? (
                  <span className="inline-flex items-center gap-0.5 text-fail">
                    <AlertTriangle className="h-2.5 w-2.5" />
                    {group.weaknessCount} gap
                  </span>
                ) : null}
                {group.dueCount > 0 ? (
                  <span className="text-warn">{group.dueCount} due</span>
                ) : null}
                {group.draftCount > 0 ? (
                  <span className="text-info">{group.draftCount} draft</span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
