"use client";

import React from "react";
import { Search, X } from "lucide-react";
import type { CardType, Difficulty } from "@/core/contracts";
import type { CardMasteryStatus, TopicGroupSummary } from "@/core/content/mastery";
import { formatHot100Topic } from "@/core/hot100";
import { useLocale } from "@/components/lib/i18n";
import { formatCardTypeLabel, formatDomainLabel } from "@/components/lib/ui-types";

export interface CardFiltersProps {
  open:boolean; setOpen:(value:boolean)=>void;
  topics: TopicGroupSummary[];
  domains: string[];
  availableTypes: CardType[];
  topicKey: string;
  onTopicChange: (value: string) => void;
  domain: string;
  onDomainChange: (value: string) => void;
  difficulty: Difficulty | "";
  onDifficultyChange: (value: Difficulty | "") => void;
  mastery: CardMasteryStatus | "";
  onMasteryChange: (value: CardMasteryStatus | "") => void;
  cardType: CardType | "";
  onCardTypeChange: (value: CardType | "") => void;
  maxMinutes: number | null;
  onMaxMinutesChange: (value: number | null) => void;
  search: string;
  onSearchChange: (value: string) => void;
  resultCount: number;
  hasActiveFilters: boolean;
  onClear: () => void;
  searchPlaceholder: string;
}

const MASTERY_OPTIONS: Array<{ value: CardMasteryStatus; label: string }> = [
  { value: "weakness", label: "Active Weakness" },
  { value: "due", label: "Due Today" },
  { value: "draft", label: "Draft in Progress" },
  { value: "mastered", label: "Independent pass" },
  { value: "studied", label: "Studied" },
  { value: "unpracticed", label: "Unpracticed" },
];

export function CardFilters({
  open,setOpen,topics,
  domains,
  availableTypes,
  topicKey,
  onTopicChange,
  domain,
  onDomainChange,
  difficulty,
  onDifficultyChange,
  mastery,
  onMasteryChange,
  cardType,
  onCardTypeChange,
  maxMinutes,
  onMaxMinutesChange,
  search,
  onSearchChange,
  resultCount,
  hasActiveFilters,
  onClear,
  searchPlaceholder,
}: CardFiltersProps) {
  const { locale } = useLocale();

  const count = [topicKey,domain,difficulty,mastery,cardType,maxMinutes].filter(Boolean).length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2.5 text-xs text-fg-secondary">
        <div className="relative min-w-[220px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
          <input
            aria-label="Search questions" type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full rounded-lg border border-border-subtle bg-surface py-2 pl-9 pr-3 text-sm text-fg-primary placeholder:text-fg-muted focus:border-accent-focus focus:outline-none"
          />
        </div>

        <button className="action" aria-expanded={open} onClick={()=>setOpen(!open)}>Filters{count ? " ("+count+")" : ""}</button>
        <div className="ml-auto flex items-center gap-2.5">
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-accent-cyan hover:bg-hover"
            >
              <X className="h-3 w-3" />
              Clear
            </button>
          ) : null}
          <span className="font-mono text-fg-muted">
            {resultCount} {locale === "zh" ? "题" : resultCount === 1 ? "card" : "cards"}
          </span>
        </div>
      </div>
      {open && <div className="flex gap-2 flex-wrap text-[13px]">
        {availableTypes.length > 1 ? (
          <select
            aria-label="Card Type"
            value={cardType}
            onChange={(e) => onCardTypeChange(e.target.value as CardType | "")}
            className="rounded-md border border-border-strong bg-surface px-2.5 py-2 text-fg-primary"
          >
            <option value="">All types</option>
            {availableTypes.map((t) => (
              <option key={t} value={t}>
                {formatCardTypeLabel(t)}
              </option>
            ))}
          </select>
        ) : null}

        {topics.length > 1 ? (
          <select
            aria-label="Topic"
            value={topicKey}
            onChange={(e) => onTopicChange(e.target.value)}
            className="rounded-md border border-border-strong bg-surface px-2.5 py-2 text-fg-primary"
          >
            <option value="">All topics</option>
            {topics.map((t) => (
              <option key={t.key} value={t.key}>
                {formatHot100Topic(t.label, locale)} ({t.masteredCount}/{t.cardCount})
              </option>
            ))}
          </select>
        ) : null}

        {domains.length > 1 ? (
          <select
            aria-label="Domain"
            value={domain}
            onChange={(e) => onDomainChange(e.target.value)}
            className="rounded-md border border-border-strong bg-surface px-2.5 py-2 text-fg-primary"
          >
            <option value="">All domains</option>
            {domains.map((d) => (
              <option key={d} value={d}>
                {formatDomainLabel(d)}
              </option>
            ))}
          </select>
        ) : null}

        <select
          aria-label="Difficulty"
          value={difficulty}
          onChange={(e) => onDifficultyChange(e.target.value as Difficulty | "")}
          className="rounded-md border border-border-strong bg-surface px-2.5 py-2 text-fg-primary"
        >
          <option value="">All difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>

        <select
          aria-label="Mastery status"
          value={mastery}
          onChange={(e) => onMasteryChange(e.target.value as CardMasteryStatus | "")}
          className="rounded-md border border-border-strong bg-surface px-2.5 py-2 text-fg-primary"
        >
          <option value="">All statuses</option>
          {MASTERY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Time budget"
          value={maxMinutes ?? ""}
          onChange={(e) =>
            onMaxMinutesChange(e.target.value ? Number(e.target.value) : null)
          }
          className="rounded-md border border-border-strong bg-surface px-2.5 py-2 text-fg-primary"
        >
          <option value="">Any duration</option>
          <option value="10">≤ 10 min</option>
          <option value="15">≤ 15 min</option>
          <option value="20">≤ 20 min</option>
          <option value="30">≤ 30 min</option>
        </select>

      </div>}
    </div>
  );
}
