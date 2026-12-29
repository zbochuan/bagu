"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Clock, Loader2, Pause, Play } from "lucide-react";
import type { AssistLevel, SessionRecord } from "@/core/contracts";
import { formatDuration, formatStageLabel } from "@/components/lib/ui-types";
import { useLocale } from "@/components/lib/i18n";
import { AssistLevelMeta, DifficultyBadge } from "@/components/ui/Badges";

export interface CodingToolbarProps {
  title: string;
  difficulty: "easy" | "medium" | "hard";
  session: SessionRecord;
  isDrill: boolean;
  isCompleted: boolean;
  isPaused: boolean;
  isLearning: boolean;
  busy: boolean;
  running: boolean;
  assistLevel: AssistLevel;
  vimEnabled: boolean;
  elapsedSeconds: number;
  remainingSeconds: number;
  savingDraft: boolean;
  lastSavedAt: string | null;
  cheatsheetOpen: boolean;
  onAssistChange: (level: AssistLevel) => void;
  onToggleVim: () => void;
  onPauseResume: () => void;
  onToggleCheatsheet: () => void;
  onRun: () => void;
}

export function CodingToolbar({
  title,
  difficulty,
  session,
  isDrill,
  isCompleted,
  isPaused,
  isLearning,
  busy,
  running,
  assistLevel,
  vimEnabled,
  elapsedSeconds,
  remainingSeconds,
  savingDraft,
  lastSavedAt,
  cheatsheetOpen,
  onAssistChange,
  onToggleVim,
  onPauseResume,
  onToggleCheatsheet,
  onRun,
}: CodingToolbarProps) {
  const { t } = useLocale();
  return (
    <div
      inert={busy}
      className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface px-3 py-1.5 shrink-0"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Link
          href={isDrill ? "/drills" : "/coding"}
          className="rounded p-1 text-fg-muted hover:bg-hover hover:text-fg-primary"
          title="Back to arena list"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="truncate text-sm font-semibold text-fg-primary">
            {title}
          </h1>
          <DifficultyBadge difficulty={difficulty} />
          <span
            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
              isLearning
                ? "border-info/35 bg-info/10 text-info"
                : "border-accent/35 bg-accent/10 text-accent-hover"
            }`}
          >
            {session.mode}
          </span>
          {session.parentSessionId ? (
            <span className="rounded border border-accent-cyan/35 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-accent-cyan">
              Retry
            </span>
          ) : null}
          <span className="rounded border border-border-subtle bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-fg-secondary">
            {formatStageLabel(session.stage)}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {/* Hot-swappable L1 / L2 / L3 Training Wheels */}
        <div className="flex flex-col items-start gap-0.5">
          <div
            className="inline-flex rounded-md border border-border-subtle bg-canvas p-0.5"
            title="Switch assistance level without losing Vim state"
          >
            {(["L1", "L2", "L3"] as const).map((lvl) => {
              const meta = AssistLevelMeta(lvl);
              const active = assistLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onAssistChange(lvl)}
                  title={meta.description}
                  className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium transition-colors ${
                    active
                      ? lvl === "L1"
                        ? "bg-pass/20 text-pass"
                        : lvl === "L2"
                          ? "bg-accent/20 text-accent-hover"
                          : "bg-warn/20 text-warn"
                      : "text-fg-muted hover:text-fg-primary"
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
          <span
            data-testid="assist-level-description"
            className="text-xs text-fg-muted leading-tight"
          >
            {AssistLevelMeta(assistLevel).description}
          </span>
        </div>

        {/* Vim toggle */}
        <button
          type="button"
          onClick={onToggleVim}
          className={`rounded border px-2 py-0.5 font-mono text-[11px] transition-colors ${
            vimEnabled
              ? "border-accent/40 bg-accent/15 text-accent-hover"
              : "border-border-subtle bg-canvas text-fg-muted hover:text-fg-primary"
          }`}
          title="Toggle Vim keybindings"
        >
          VIM
        </button>

        {/* Timer */}
        <span
          className={`inline-flex items-center gap-1 rounded border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-[11px] ${
            isDrill && remainingSeconds < 30 ? "text-fail" : "text-fg-secondary"
          }`}
          title={isDrill ? "3-minute drill countdown" : "Elapsed session time"}
        >
          <Clock className="h-3 w-3" />
          {isDrill ? formatDuration(remainingSeconds) : formatDuration(elapsedSeconds)}
        </span>

        {/* Save status */}
        <span className="hidden xl:inline font-mono text-[10px] text-fg-muted">
          {savingDraft ? "Saving..." : lastSavedAt ? `Saved ${lastSavedAt}` : `v${session.version}`}
        </span>

        {/* Pause / Resume */}
        {!isCompleted ? (
          <button
            type="button"
            onClick={onPauseResume}
            className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-elevated px-2 py-1 text-xs text-fg-secondary hover:bg-hover hover:text-fg-primary"
          >
            {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            <span className="hidden sm:inline">{isPaused ? t("arena.resume") : t("arena.pause")}</span>
          </button>
        ) : null}

        {/* Cheatsheet toggle */}
        <button
          type="button"
          onClick={onToggleCheatsheet}
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition-colors ${
            cheatsheetOpen
              ? "border-accent-cyan/40 bg-accent-cyan/15 text-accent-cyan"
              : "border-border-subtle bg-elevated text-fg-secondary hover:text-fg-primary"
          }`}
        >
          <BookOpen className="h-3 w-3" />
          <span className="hidden md:inline">{t("arena.cheatsheet")}</span>
        </button>

        {/* Run Code button (EXPLICIT user action only) */}
        <button
          type="button"
          disabled={running || isCompleted || isPaused}
          onClick={onRun}
          className="inline-flex items-center gap-1.5 rounded-md bg-pass px-3 py-1 text-xs font-semibold text-canvas hover:bg-pass/90 disabled:opacity-50 transition-colors"
        >
          {running ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          {t("arena.runCode")}
        </button>
      </div>
    </div>
  );
}
