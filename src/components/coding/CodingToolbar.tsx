"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Clock, Loader2, PanelLeftClose, PanelLeftOpen, Pause, Play } from "lucide-react";
import { hot100 } from "@/core/hot100";
import type { AssistLevel, SessionRecord } from "@/core/contracts";
import { dateLocale, formatDuration, formatStageLabel } from "@/components/lib/ui-types";
import { useLocale } from "@/components/lib/i18n";
import { Options } from "../ui/Options";
import { useOrigin } from "../lib/practice-origin";
import { AssistLevelMeta } from "@/components/ui/Badges";

export interface CodingToolbarProps {
  problemOpen?: boolean;
  onProblemToggle?: () => void;
  onBack?: (path: string) => void;
  focus?: boolean;
  onFocusToggle?: () => void;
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
  lastSavedAt: Date | null;
  cheatsheetOpen: boolean;
  onAssistChange: (level: AssistLevel) => void;
  onToggleVim: () => void;
  onPauseResume: () => void;
  onToggleCheatsheet: () => void;
  onRun: () => void;
}

export function canRunCode(stage?: SessionRecord["stage"]) {
  return stage === "CODING" || stage === "FOLLOW_UP" || stage === "GUIDED_REVIEW";
}

export function CodingToolbar({
  problemOpen,
  onProblemToggle,
  onBack,
  focus,
  onFocusToggle,
  title,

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
  const { t, locale } = useLocale();
  const zh = locale === "zh";
  const { origin, label } = useOrigin(session.id);
  const tab = session.cardId.startsWith("pycourse.") ? "python-course"
    : isDrill ? "drills" : hot100.has(session.cardId) ? "algorithms" : "ai-coding";
  const path = origin || "/library?tab=" + tab;
  const problemLabel = problemOpen ? (zh ? "收起题面" : "Hide problem") : (zh ? "显示题面" : "Show problem");
  const meta = AssistLevelMeta(assistLevel);
  const coding = session.stage === "CODING";
  return (
    <header className="coding-bar" inert={busy}>
      <div className="coding-heading">
        <Link
          href={path}
          aria-label={label}
          title={label}
          onNavigate={(event) => {
            if (onBack) {
              event.preventDefault();
              onBack(path);
            }
          }}
        >
          <ArrowLeft size={18} />
        </Link>
        <h1 title={title}>{title}</h1>
        <span>{formatStageLabel(session.stage)}</span>
        <span className="ml-auto text-fg-muted">
          {isLearning ? (zh ? "学习" : "Learning") : "Practice"}
          {session.parentSessionId ? " · Retry" : ""}
        </span>
        <span
          title={isDrill ? "Drill countdown" : "Elapsed session time"}
          className={isDrill && remainingSeconds < 30 ? "text-fail" : ""}
        >
          <Clock size={14} /> {formatDuration(isDrill ? remainingSeconds : elapsedSeconds)}
        </span>
        {!isCompleted && (
          <button className={isPaused ? "main-tool" : ""} onClick={onPauseResume}>
            {isPaused ? <Play size={14} /> : <Pause size={14} />}
            {isPaused ? t("arena.resume") : t("arena.pause")}
          </button>
        )}
        {canRunCode(session.stage) && (
          <button disabled={running} onClick={onRun} className={coding ? "main-tool" : ""}>
            {running ? <Loader2 className="animate-spin" size={15} /> : <Play size={15} />}
            {t("arena.runCode")}
          </button>
        )}
      </div>
      <div className="coding-tools">
        {onProblemToggle && (
          <button aria-expanded={problemOpen} aria-label={problemLabel} title={problemLabel} onClick={onProblemToggle}>
            {problemOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
          </button>
        )}
        <Options
          label={zh ? "编辑器设置" : "Editor options"}
          trigger={
            <>
              {meta.label}
              {vimEnabled ? " · Vim" : ""} ⌄
            </>
          }
        >
          {(["L1", "L2", "L3"] as const).map((level) => {
            const info = AssistLevelMeta(level);
            return (
              <button
                key={level}
                disabled={!canRunCode(session.stage)}
                aria-pressed={level === assistLevel}
                onClick={() => onAssistChange(level)}
              >
                {info.label}
                <small>{info.description}</small>
              </button>
            );
          })}
          <button aria-pressed={vimEnabled} onClick={onToggleVim}>
            Vim {vimEnabled ? "✓" : ""}
          </button>
        </Options>
        <span data-testid="assist-level-description">{meta.description}</span>
        <span className="ml-auto">
          {savingDraft ? (zh ? "保存中…" : "Saving…") : lastSavedAt &&
            (zh ? "已保存 " : "Saved ") + lastSavedAt.toLocaleTimeString(dateLocale(locale))}
        </span>
        <button aria-expanded={cheatsheetOpen} onClick={onToggleCheatsheet}>
          <BookOpen size={14} />
          {t("arena.cheatsheet")}
        </button>
        {onFocusToggle && (
          <button aria-pressed={focus} onClick={onFocusToggle}>
            {focus ? (zh ? "显示考官" : "Show examiner") : zh ? "专注编写" : "Focus editor"}
          </button>
        )}
      </div>
    </header>
  );
}
