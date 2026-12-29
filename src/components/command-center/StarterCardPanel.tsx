"use client";

import React from "react";
import { Loader2, Play, RefreshCw, Sparkles } from "lucide-react";
import { formatHot100Topic, hot100 } from "@/core/hot100";
import type { SessionMode } from "@/core/contracts";
import type { CommandCenterData } from "@/components/lib/ui-types";
import { useLocale } from "@/components/lib/i18n";
import { CardTypeBadge, DifficultyBadge } from "@/components/ui/Badges";

interface StarterCardPanelProps {
  starterCard: CommandCenterData["starterCard"];
  starterMode: SessionMode;
  isPrimaryCta: boolean;
  launching: boolean;
  syncing: boolean;
  onModeChange: (mode: SessionMode) => void;
  onLaunchStarter: () => void;
  onSync: () => void;
}

export function StarterCardPanel({
  starterCard,
  starterMode,
  isPrimaryCta,
  launching,
  syncing,
  onModeChange,
  onLaunchStarter,
  onSync,
}: StarterCardPanelProps) {
  const { locale, t } = useLocale();

  return (
    <div className="rounded-xl border border-border-subtle bg-surface p-6 space-y-4">
      <div className="flex items-start gap-3">
        <Sparkles className="h-5 w-5 text-accent-cyan shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-semibold text-fg-primary">
            {t("cc.noReviewsDue")}
          </h3>
          <p className="mt-1 text-xs text-fg-secondary leading-relaxed">
            {starterCard
              ? "Rate a practice attempt to schedule its first review. New problems can wait until you’re ready."
              : "No cards indexed yet. Click Sync Content to load Hot 100 and the interview exercises."}
          </p>
        </div>
      </div>

      {starterCard ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-strong bg-elevated/60 p-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <CardTypeBadge type={starterCard.type} />
              <DifficultyBadge difficulty={starterCard.difficulty} />
              <span className="font-mono text-xs text-accent-cyan">
                {starterCard.type === "leetcode" ? "HOT 100" : "STARTER"}
              </span>
            </div>
            <div className="text-sm font-semibold text-fg-primary">
              {starterCard.title}
            </div>
            <div className="font-mono text-xs text-fg-muted">
              {(() => {
                const hot = hot100.get(starterCard.id);
                if (!hot) return starterCard.id;
                return locale === "zh"
                  ? hot.title
                  : `LeetCode #${hot.number} · ${formatHot100Topic(hot.topic, locale)}`;
              })()}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={starterMode}
              onChange={(e) => onModeChange(e.target.value as SessionMode)}
              className="rounded-md border border-border-strong bg-canvas px-2 py-1.5 text-xs text-fg-primary focus:border-accent-focus focus:outline-none"
            >
              <option value="practice">Practice</option>
              <option value="learning">Learning</option>
            </select>
            <button
              type="button"
              disabled={launching}
              onClick={onLaunchStarter}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-50 transition-colors ${
                isPrimaryCta
                  ? "bg-accent text-white hover:bg-accent-bg-hover"
                  : "border border-border-strong bg-elevated text-fg-primary hover:bg-hover"
              }`}
            >
              {launching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {t("cc.launchStarter")}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={onSync}
          disabled={syncing}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium disabled:opacity-50 transition-colors ${
            isPrimaryCta
              ? "bg-accent text-white hover:bg-accent-bg-hover"
              : "border border-border-strong bg-elevated text-fg-primary hover:bg-hover"
          }`}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
          Sync Seed Pack
        </button>
      )}
    </div>
  );
}
