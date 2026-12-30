"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import type { TopicGroupSummary } from "@/core/content/mastery";
import type { CardRecord } from "@/core/contracts";
import { formatHot100Topic } from "@/core/hot100";
import { useLocale } from "@/components/lib/i18n";

interface Props {
  groups: TopicGroupSummary[];
  title: string;
  cards: CardRecord[];
  groupKey: (card: CardRecord) => string;
  renderCard: (card: CardRecord) => ReactNode;
}

export function TopicRoadmap({ groups, title, cards, groupKey, renderCard }: Props) {
  const { locale } = useLocale();
  const [closed, setClosed] = useState<string[]>([]);
  const indexed = Map.groupBy(cards, groupKey);
  const total = groups.reduce((n, g) => n + g.cardCount, 0);
  const mastered = groups.reduce((n, g) => n + g.masteredCount, 0);
  return (
    <section className="roadmap">
      <div className="flex justify-between mb-3 text-[13px] text-fg-muted">
        <h2>{title}</h2>
        <span>
          {mastered} / {total} mastered
        </span>
      </div>
      {groups.map((group) => {
        const items = indexed.get(group.key);
        if (!items) return null;
        const open = !closed.includes(group.key);
        return (
          <section key={group.key}>
            <button
              className="topic"
              aria-expanded={open}
              onClick={() => setClosed(open ? [...closed, group.key] : closed.filter((k) => k !== group.key))}
            >
              <ChevronDown size={16} className={open ? "" : "-rotate-90"} />
              <strong>{formatHot100Topic(group.label, locale)}</strong>
              <span className="ml-auto">
                {group.masteredCount} / {group.cardCount}
              </span>
              <progress max={group.cardCount} value={group.masteredCount} />
            </button>
            {open && items.map(renderCard)}
          </section>
        );
      })}
    </section>
  );
}
