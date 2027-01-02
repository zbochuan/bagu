"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useOrigin } from "../lib/practice-origin";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  EyeOff,
  Loader2,
  Lock,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { analyzeExpressionStructure } from "@/core/assessment";
import {
  canExpandBaguChecklist,
  isOpeningPromptMessage,
  resolveBaguPromptDisplay,
  resolveLearningOutlineVisible,
  shouldOfferRedoSession,
} from "@/core/session";
import { targetProbesForStrictness } from "@/core/session/fsm";
import { apiPost } from "@/components/lib/api-client";
import { useLocale } from "@/components/lib/i18n";
import { formatStageLabel } from "@/components/lib/ui-types";
import { AssistantStatusBadge, DifficultyBadge } from "@/components/ui/Badges";
import { usePrivacyPolicy } from "@/components/layout/AppShell";
import { MarkdownView } from "@/components/ui/MarkdownView";
import { CheatsheetDrawer } from "@/components/coding/CheatsheetDrawer";
import { DebriefPanel } from "@/components/coding/DebriefPanel";
import type { EvidenceTarget } from "@/components/coding/evidence-labels";
import { BaguAnswerComposer } from "@/components/bagu/BaguAnswerComposer";
import { resolveBaguTurnKey } from "@/components/bagu/composer-helpers";
import { ReferenceAnswerPanel } from "@/components/bagu/ReferenceAnswerPanel";
import { AssistantProgress } from "@/components/lib/AssistantProgress";
import { usePracticeSession } from "@/components/lib/usePracticeSession";
import { useStartRelatedSession } from "@/components/lib/useStartRelatedSession";

export function BaguArenaView({ sessionId }: { sessionId: string }) {
  const router=useRouter();
  const {origin,label}=useOrigin(sessionId);
  const { locale, t } = useLocale();
  const {
    data, draft, edit, command, error, loading, busy, progress, sending, hintLoading, evaluating,
    completing, submit: handleSubmitAnswer, handleHint, handlePauseResume,
    handleEvaluate, handleComplete, refresh, refreshTakeaways,
    saveBeforeLeaving,
  } = usePracticeSession(sessionId);
  const { assistantStatus } = usePrivacyPolicy();
  const answer = draft.draftAnswer;
  const [showDebrief, setShowDebrief] = useState(false);
  const [manualOutlineOpen, setManualOutlineOpen] = useState<boolean | null>(null);
  const prevUserTurnsRef = useRef(0);
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const { starting, startError, startBlindPractice, startRedoSession } =
    useStartRelatedSession(data?.session, data?.snapshot.payload.type);
  const handleCheatsheetLookup = useCallback(
    async (cheatsheetId: string, title: string) => {
      try {
        await apiPost(`/api/sessions/${encodeURIComponent(sessionId)}/observe`, {
          eventType: "syntax_lookup",
          payload: { cheatsheetId, title },
        });
      } catch {
        // ignore telemetry failure
      }
    },
    [sessionId],
  );
  const stage = data?.session.stage;
  const pausedFromStage = data?.session.pausedFromStage ?? null;
  const mode = data?.session.mode ?? "practice";
  const observedUserTurnCount = data ? data.messages.filter((m) => m.role === "user").length : 0;
  useEffect(() => {
    if (prevUserTurnsRef.current === 0 && observedUserTurnCount > 0) {
      setManualOutlineOpen(null);
    }
    prevUserTurnsRef.current = observedUserTurnCount;
  }, [observedUserTurnCount]);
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

  const handleJumpToEvidence = (target: EvidenceTarget) => {
    if (target.kind !== "message") return;
    setHighlightedMsgId(target.id);
    const el = document.querySelector(`[data-message-id="${CSS.escape(target.id)}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => {
      setHighlightedMsgId((cur) => (cur === target.id ? null : cur));
    }, 2400);
  };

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
        <button className="action" onClick={()=>window.location.reload()}>Retry</button>
        <Link href={origin || "/bagu"} aria-label={origin ? label : "Back to Library"} className="text-xs text-accent-hover hover:underline">
          ← {origin?label:"Back to Library"}
        </Link>
      </div>
    );
  }

  const { session, snapshot } = data;
  const isCompleted = session.stage === "COMPLETED";
  const isPaused = session.stage === "PAUSED";
  const isPractice = session.mode === "practice";
  const isLearning = session.mode === "learning";
  const hasExaminerOpening = data.messages.some((m) => isOpeningPromptMessage(m));
  const { outlineMarkdown, useFoldedLearningOutline, promptCardMarkdown } =
    resolveBaguPromptDisplay({
      mode: session.mode,
      isChecklistUnlocked,
      promptMarkdown: snapshot.payload.prompt_markdown,
    });
  const showPromptCard = !isPractice || isChecklistUnlocked || !hasExaminerOpening;
  const userMessages = data.messages.filter((m) => m.role === "user");
  const userTurnCount = userMessages.length;
  const isLearningOutlineVisible = resolveLearningOutlineVisible({
    manualOpen: manualOutlineOpen,
    userTurnCount,
    isCompleted,
  });
  const targetProbes = targetProbesForStrictness(session.strictness);
  const turnKey = resolveBaguTurnKey(session.id, data.messages);
  const expressionAnalysis = analyzeExpressionStructure(
    userMessages.length > 0
      ? userMessages.map((m) => m.content)
      : answer.trim()
        ? [answer]
        : [],
  );
  const effectiveAssessments = isCompleted
    ? data.assessments
    : data.debrief?.assessments ?? data.assessments;
  const canRedo = shouldOfferRedoSession({
    mode: session.mode,
    stage: session.stage,
    endReason: session.endReason,
    solutionExposed: session.solutionExposed,
    assessments: effectiveAssessments,
  });
  const referenceAnswer = snapshot.payload.reference_answer;
  const showReferenceAnswer = Boolean(
    referenceAnswer && (isLearning || isChecklistUnlocked),
  );
  const canOpenCheatsheet = isLearning || isChecklistUnlocked;
  const refCheatsheetCount = snapshot.payload.cheatsheet_refs.length;
  const displayError = error ?? startError;

  return (
    <div className="flex flex-1 min-h-0">
      <div className="mx-auto w-full max-w-4xl flex-1 min-w-0 px-6 py-6 space-y-5">
        {/* Header */}
        <div inert={busy} className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              onNavigate={async e=>{e.preventDefault();if(await saveBeforeLeaving())router.push(origin || "/bagu");}}
              href={origin || "/bagu"} aria-label={origin ? label : "Back to Library"}
              className="rounded p-1.5 text-fg-muted hover:bg-hover hover:text-fg-primary"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-0.5">
                <DifficultyBadge difficulty={snapshot.payload.difficulty} />
                <span className="rounded border border-warn/35 bg-warn/10 px-1.5 py-0.5 font-mono text-xs uppercase text-warn">
                  {session.strictness}
                </span>
                <span className="rounded border border-border-subtle bg-elevated px-1.5 py-0.5 font-mono text-xs uppercase text-fg-secondary">
                  {session.mode}
                </span>
                {session.parentSessionId ? (
                  <span className="rounded border border-accent-cyan/35 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-xs uppercase text-accent-cyan">
                    Retry
                  </span>
                ) : null}
                <span className="font-mono text-xs text-fg-muted">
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
                {isPaused ? t("arena.resume") : t("arena.pause")}
              </button>
            ) : null}
            {canOpenCheatsheet ? (
              <button
                type="button"
                onClick={() => setCheatsheetOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  cheatsheetOpen
                    ? "border-accent-cyan/50 bg-accent-cyan/15 text-accent-cyan"
                    : "border-border-subtle bg-surface text-fg-secondary hover:bg-hover hover:text-fg-primary"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                {t("arena.cheatsheet")}
                {refCheatsheetCount > 0 ? (
                  <span className="rounded bg-accent-cyan/15 px-1 font-mono text-xs text-accent-cyan">
                    {refCheatsheetCount}
                  </span>
                ) : null}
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
              {t("arena.checklistDiff")}
            </button>
          </div>
        </div>

        {displayError ? (
          <div className="rounded-lg border border-fail/35 bg-fail/10 px-4 py-2 text-xs text-fail">
            {displayError}
          </div>
        ) : null}

        {showPromptCard ? (
          <div className="rounded-xl border border-border-subtle bg-surface p-5">
            <div className="font-mono text-xs uppercase tracking-widest text-accent-cyan mb-2">
              {isPractice && !isChecklistUnlocked ? "Prompt" : isChecklistUnlocked && isPractice ? "Full Prompt & Outline" : "Prompt"}
            </div>
            {promptCardMarkdown.trim().length > 0 ? (
              <MarkdownView content={promptCardMarkdown} />
            ) : null}
            {useFoldedLearningOutline ? (
              <div className={promptCardMarkdown.trim().length > 0 ? "mt-3 border-t border-border-subtle pt-3" : ""}>
                <button
                  type="button"
                  aria-expanded={isLearningOutlineVisible}
                  onClick={() => setManualOutlineOpen(!isLearningOutlineVisible)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-secondary hover:text-fg-primary transition-colors"
                >
                  {isLearningOutlineVisible ? (
                    <ChevronDown className="h-3.5 w-3.5 text-accent-cyan" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-fg-muted" />
                  )}
                  {isLearningOutlineVisible
                    ? "Hide Key Concepts Outline"
                    : "Show Key Concepts Outline"}
                  {!isLearningOutlineVisible ? (
                    <span className="text-fg-muted font-normal">
                      (collapsed until first attempt to avoid spoiling the opening probe)
                    </span>
                  ) : null}
                </button>
                {isLearningOutlineVisible ? (
                  <div className="mt-2 rounded-lg border border-border-subtle bg-elevated/40 p-3">
                    <MarkdownView content={outlineMarkdown} />
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Transcript */}
        <div className="space-y-3">
          {data.messages.map((msg) => (
            <div
              key={msg.id}
              data-message-id={msg.id}
              className={`rounded-xl border px-4 py-3 transition-all ${
                msg.role === "user"
                  ? "ml-8 border-accent/35 bg-accent/10"
                  : "mr-8 border-border-subtle bg-surface"
              } ${highlightedMsgId === msg.id ? "ring-2 ring-accent-cyan border-accent-cyan" : ""}`}
            >
              <div className="flex items-center justify-between font-mono text-xs uppercase tracking-wider text-fg-muted mb-1">
                <span>{msg.role === "user" ? "Your Answer" : "Socratic Examiner"}</span>
                {msg.hintTier ? <span className="text-warn">hint: {msg.hintTier}</span> : null}
              </div>
              <MarkdownView content={msg.content} />
            </div>
          ))}
        </div>

        <AssistantProgress {...progress} />

        {/* Answer Input: Freeform / Bullet Schema + Push-to-Talk + 90s Golden Window */}
        {!isCompleted && stage !== "DEBRIEF" ? (
          <BaguAnswerComposer
            answer={answer}
            turnKey={turnKey}
            isPaused={isPaused}
            busy={busy}
            sending={sending}
            hintLoading={hintLoading}
            onChange={(nextAnswer) => edit({ draftAnswer: nextAnswer })}
            onSubmit={(e) => void handleSubmitAnswer(e)}
            onHint={(tier) => void handleHint(tier)}
            onGiveUp={session.solutionExposed ? undefined : () => void command("give-up")}
            placeholder={`Write your explanation in plain text or switch to Bullet Schema / Voice. Reference answers stay withheld until grilling finishes (up to ${targetProbes} probes for ${session.strictness}).`}
          />
        ) : null}

        {showReferenceAnswer && referenceAnswer ? (
          <ReferenceAnswerPanel
            referenceAnswer={referenceAnswer}
            contextLabel={
              isLearning
                ? "Learning mode — study intuition, 90s script, and pitfalls before blind testing"
                : "Revealed — compare your recall against the model answer"
            }
            action={
              canRedo ? (
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => void startRedoSession()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-warn px-3 py-1.5 text-xs font-semibold text-canvas hover:bg-warn/90 disabled:opacity-50"
                >
                  {starting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  Hide Answer · Redo Now
                </button>
              ) : undefined
            }
          />
        ) : null}

        {isChecklistUnlocked ? (
          <div hidden={!showDebrief} inert={busy || isPaused || !showDebrief} className="rounded-xl border border-border-subtle bg-surface p-5">
            <DebriefPanel
              key={session.id}
              showCompletionCard={showDebrief}
              reviewReady={isCompleted || stage === "DEBRIEF" || stage === "GUIDED_REVIEW"}
              mode={session.mode}
              rubric={snapshot.payload.rubric}
              debrief={data.debrief}
              assessments={data.assessments}
              observations={data.observations}
              messages={data.messages}
              fsrsPreview={data.fsrsPreview}
              suggestedRating={data.debrief?.suggestedRating ?? session.aiSuggestedRating}
              isCompleted={isCompleted}
              userFinalRating={session.userFinalRating}
              evaluating={evaluating}
              completing={completing}
              solutionExposed={session.solutionExposed}
              completionSummary={data.completionSummary}
              fallbackRoute="/bagu"
              fallbackLabel="Browse Bagu Arena"
              weaknesses={data.weaknesses}
              drillMatches={data.drillMatches}
              knownSkillIds={data.knownSkillIds}
              cardId={data.card.id}
              sessionId={session.id}
              skillIds={data.card.skillIds}
              takeaways={data.takeaways}
              onTakeawaysChanged={() => void refreshTakeaways()}
              onWeaknessUpdated={() => void refresh()}
              onEvaluate={(preferManual) => void handleEvaluate(preferManual)}
              onComplete={(rating, manual, enroll) => void handleComplete(rating, manual, enroll)}
              expressionAnalysis={expressionAnalysis}
              showRedo={canRedo}
              redoing={starting}
              secondaryFinishAction={!isCompleted}
              onRedo={() => void startRedoSession()}
              onJumpToEvidence={handleJumpToEvidence}
            />
          </div>
        ) : null}

        {isLearning ? (
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-5 py-4 ${
              isCompleted && !showDebrief
                ? "border-accent/35 bg-accent/10"
                : "border-border-strong bg-elevated/50"
            }`}
          >
            <div className="space-y-0.5 min-w-0">
              <div className="text-sm font-semibold text-fg-primary">
                Ready to test unassisted recall?
              </div>
              <p className="text-xs text-fg-secondary">
                {locale === "zh"
                  ? "合上参考 · 开始盲测检验：为本题创建全新的练习会话，重新隐藏参考答案、大纲与清单。"
                  : "Starts a fresh Practice session for this card with the reference answer, outline, and checklist hidden."}
              </p>
            </div>
            <button
              type="button"
              disabled={starting}
              onClick={() => void startBlindPractice()}
              className={`shrink-0 inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold disabled:opacity-50 transition-colors ${
                isCompleted && !showDebrief
                  ? "bg-accent text-white hover:bg-accent-bg-hover"
                  : "border border-accent/40 bg-accent/15 text-accent-hover hover:bg-accent/25"
              }`}
            >
              {starting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" />
              )}
              Close Reference · Start Blind Practice
            </button>
          </div>
        ) : null}
      </div>

      <CheatsheetDrawer
        open={cheatsheetOpen && canOpenCheatsheet}
        onClose={() => setCheatsheetOpen(false)}
        cheatsheets={data.cheatsheets}
        referencedIds={snapshot.payload.cheatsheet_refs}
        assistLevel={isLearning ? "L1" : session.assistLevel}
        onLookup={(id, title) => { if (!isCompleted) void handleCheatsheetLookup(id, title); }}
      />
    </div>
  );
}
