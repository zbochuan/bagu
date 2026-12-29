"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ClipboardCheck,
  Flag,
  Lightbulb,
  Loader2,
  Lock,
  Pause,
  Play,
  Send,
} from "lucide-react";
import {
  canExpandBaguChecklist,
  extractBaguPromptParts,
  isOpeningPromptMessage,
} from "@/core/session";
import { formatStageLabel } from "@/components/lib/ui-types";
import { targetProbesForStrictness } from "@/core/session/fsm";
import { AssistantStatusBadge, DifficultyBadge } from "@/components/ui/Badges";
import { usePrivacyPolicy } from "@/components/layout/AppShell";
import { MarkdownView } from "@/components/ui/MarkdownView";
import { DebriefPanel } from "@/components/coding/DebriefPanel";

import { AssistantProgress } from "@/components/lib/AssistantProgress";
import { usePracticeSession } from "@/components/lib/usePracticeSession";
export function BaguArenaView({ sessionId }: { sessionId: string }) {
  const {
    data, draft, edit, command, error, loading, busy, progress, sending, hintLoading, evaluating,
    completing, submit: handleSubmitAnswer, handleHint, handlePauseResume,
    handleEvaluate, handleComplete,
  } = usePracticeSession(sessionId);
  const { assistantStatus } = usePrivacyPolicy();
  const answer = draft.draftAnswer;
  const handleGiveUp = () => command("give-up");
  const [showDebrief, setShowDebrief] = useState(false);
  const stage = data?.session.stage;
  const pausedFromStage = data?.session.pausedFromStage ?? null;
  const mode = data?.session.mode ?? "practice";
  const isChecklistUnlocked = stage
    ? canExpandBaguChecklist(mode, stage, pausedFromStage)
    : false;
  useEffect(() => {
    if (!stage) return;
    if (canExpandBaguChecklist("practice", stage, pausedFromStage)) {
      setShowDebrief(true);
    } else if (mode === "practice") {
      setShowDebrief(false);
    }
  }, [stage, pausedFromStage, mode]);

  if (loading && !data) {
    return (
      <div className="flex flex-1 items-center justify-center py-24 text-sm text-fg-muted">
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
        Loading Bagu grilling session...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-lg py-20 px-6 text-center space-y-3">
        <p className="text-sm text-fail">{error ?? "Session not found"}</p>
        <Link href="/bagu" className="text-xs text-accent-hover hover:underline">
          ← Back to Bagu Arena
        </Link>
      </div>
    );
  }

  const { session, snapshot } = data;
  const isCompleted = session.stage === "COMPLETED";
  const isPaused = session.stage === "PAUSED";
  const isPractice = session.mode === "practice";
  const hasExaminerOpening = data.messages.some((m) => isOpeningPromptMessage(m));
  const { openingPrompt } = extractBaguPromptParts(snapshot.payload.prompt_markdown);
  const showPromptCard = !isPractice || isChecklistUnlocked || !hasExaminerOpening;
  const promptCardMarkdown = isPractice && !isChecklistUnlocked
    ? openingPrompt || snapshot.payload.prompt_markdown
    : snapshot.payload.prompt_markdown;
  const userTurnCount = data.messages.filter((m) => m.role === "user").length;
  const targetProbes = targetProbesForStrictness(session.strictness);

  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-6 space-y-5">
      {/* Header */}
      <div inert={busy} className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/bagu"
            className="rounded p-1.5 text-fg-muted hover:bg-hover hover:text-fg-primary"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-0.5">
              <DifficultyBadge difficulty={snapshot.payload.difficulty} />
              <span className="rounded border border-warn/35 bg-warn/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-warn">
                {session.strictness}
              </span>
              <span className="rounded border border-border-subtle bg-elevated px-1.5 py-0.5 font-mono text-[10px] uppercase text-fg-secondary">
                {session.mode}
              </span>
              <span className="font-mono text-[10px] text-fg-muted">
                {formatStageLabel(session.stage)} · {userTurnCount}/{targetProbes} probes
              </span>
              <AssistantStatusBadge status={assistantStatus} compact />
            </div>
            <h1 className="text-lg font-semibold text-fg-primary truncate">
              {snapshot.payload.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isCompleted ? (
            <button
              type="button"
              onClick={() => void handlePauseResume()}
              className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface px-2.5 py-1.5 text-xs text-fg-secondary hover:bg-hover hover:text-fg-primary"
            >
              {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {isPaused ? "Resume" : "Pause"}
            </button>
          ) : null}
          <button
            type="button"
            disabled={!isChecklistUnlocked}
            title={
              isChecklistUnlocked
                ? "Toggle Checklist Diff"
                : "Locked in Practice mode until grilling finishes or you click End & Reveal Checklist."
            }
            onClick={() => {
              if (isChecklistUnlocked) setShowDebrief((v) => !v);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              !isChecklistUnlocked
                ? "cursor-not-allowed border-border-subtle bg-surface/60 text-fg-muted opacity-60"
                : showDebrief
                  ? "border-accent bg-accent/20 text-accent-hover"
                  : "border-border-strong bg-surface text-fg-primary hover:bg-hover"
            }`}
          >
            {isChecklistUnlocked ? (
              <ClipboardCheck className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
            Checklist Diff
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-fail/35 bg-fail/10 px-4 py-2 text-xs text-fail">
          {error}
        </div>
      ) : null}

      {/* Core Question Card: hidden during active Practice grilling so the examiner opening is the single focus */}
      {showPromptCard ? (
        <div className="rounded-xl border border-border-subtle bg-surface p-5">
          <div className="font-mono text-[10px] uppercase tracking-widest text-accent-cyan mb-2">
            {isPractice && !isChecklistUnlocked ? "Prompt" : isChecklistUnlocked && isPractice ? "Full Prompt & Outline" : "Prompt"}
          </div>
          <MarkdownView content={promptCardMarkdown} />
        </div>
      ) : null}

      {/* Transcript */}
      <div className="space-y-3">
        {data.messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-xl border px-4 py-3 ${
              msg.role === "user"
                ? "ml-8 border-accent/35 bg-accent/10"
                : "mr-8 border-border-subtle bg-surface"
            }`}
          >
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-fg-muted mb-1">
              <span>{msg.role === "user" ? "Your Answer" : "Socratic Examiner"}</span>
              {msg.hintTier ? <span className="text-warn">hint: {msg.hintTier}</span> : null}
            </div>
            <MarkdownView content={msg.content} />
          </div>
        ))}
      </div>

      <AssistantProgress {...progress} />

      {/* Answer Input */}
      {!isCompleted ? (
        <form inert={busy}
          onSubmit={(e) => void handleSubmitAnswer(e)}
          className="rounded-xl border border-border-subtle bg-surface p-4 space-y-3"
        >
          <textarea
            rows={4}
            value={answer}
            disabled={isPaused}
            onChange={(e) => edit({ draftAnswer: e.target.value })}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void handleSubmitAnswer();
              }
            }}
            placeholder={`Write your explanation in plain text. Reference answers stay withheld until grilling finishes (up to ${targetProbes} probes for ${session.strictness}).`}
            className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2.5 text-sm text-fg-primary placeholder:text-fg-muted focus:border-accent focus:outline-none disabled:opacity-50"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Lightbulb className="h-3.5 w-3.5 text-warn" />
              {([
                { tier: "outline", label: "Outline Hint" },
                { tier: "intuition", label: "Hint: Intuition" },
                { tier: "key_api", label: "Hint: Key Concepts" },
              ] as const).map(({ tier, label }) => (
                <button
                  key={tier}
                  type="button"
                  disabled={hintLoading !== null || isPaused}
                  onClick={() => void handleHint(tier)}
                  className="rounded border border-border-subtle bg-elevated px-2 py-1 text-[11px] text-fg-secondary hover:text-warn disabled:opacity-50"
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                disabled={isPaused}
                onClick={() => void handleGiveUp()}
                className="inline-flex items-center gap-1 rounded border border-border-subtle bg-elevated px-2 py-1 text-[11px] text-fg-muted hover:text-warn"
              >
                <Flag className="h-3 w-3" />
                End &amp; Reveal Checklist
              </button>
            </div>
            <button
              type="submit"
              disabled={sending || !answer.trim() || isPaused}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-1.5 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
            >
              {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Submit Answer
            </button>
          </div>
        </form>
      ) : null}

      {/* Checklist Diff & Debrief */}
      {showDebrief && isChecklistUnlocked ? (
        <div inert={busy} className="rounded-xl border border-border-subtle bg-surface p-5">
          <DebriefPanel
            mode={session.mode}
            rubric={snapshot.payload.rubric}
            debrief={data.debrief}
            assessments={data.assessments}
            fsrsPreview={data.fsrsPreview}
            suggestedRating={data.debrief?.suggestedRating ?? session.aiSuggestedRating}
            isCompleted={isCompleted}
            userFinalRating={session.userFinalRating}
            evaluating={evaluating}
            completing={completing}
            onEvaluate={(preferManual) => void handleEvaluate(preferManual)}
            onComplete={(rating, manual) => void handleComplete(rating, manual)}
          />
        </div>
      ) : null}
    </div>
  );
}
