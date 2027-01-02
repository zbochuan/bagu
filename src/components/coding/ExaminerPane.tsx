"use client";

import React, { useEffect, useRef, type ComponentProps, type FormEvent } from "react";
import {
  ClipboardCheck,
  Lightbulb,
  Loader2,
  MessageCircleDashed,
  MessageSquare,
  Send,
} from "lucide-react";
import type { FsrsRating, HintTier, WeaknessEnrollment } from "@/core/contracts";
import { assessmentAssistLevel } from "@/core/assessment";
import { isCodingQuestion } from "@/core/session/coding-question";
import { shouldOfferFollowUp } from "@/core/session/fsm";
import type { SessionDetailData } from "@/components/lib/ui-types";
import { usePrivacyPolicy } from "@/components/layout/AppShell";
import { useLocale } from "@/components/lib/i18n";
import { AssistantProgress } from "@/components/lib/AssistantProgress";
import { MarkdownView } from "@/components/ui/MarkdownView";
import { DebriefPanel, type ManualAssessmentDraft } from "@/components/coding/DebriefPanel";
import type { EvidenceTarget } from "@/components/coding/evidence-labels";

export interface ExaminerPaneProps {
  visible: boolean;
  data: SessionDetailData;
  isDrill: boolean;
  isCompleted: boolean;
  isPaused: boolean;
  busy: boolean;
  rightTab: "examiner" | "debrief";
  setRightTab: (tab: "examiner" | "debrief") => void;
  answerInput: string;
  onAnswerChange: (val: string) => void;
  sendingAnswer: boolean;
  evaluating: boolean;
  completing: boolean;
  hintLoading: HintTier | null;
  progress: ComponentProps<typeof AssistantProgress>;
  onHint: (tier: HintTier) => void;
  onSendAnswer: (e?: FormEvent, intent?: "answer" | "question") => void;
  onEvaluate: (preferManual: boolean) => void;
  onComplete: (
    rating: FsrsRating | null,
    manual?: ManualAssessmentDraft[],
    enrollWeaknesses?: WeaknessEnrollment[],
  ) => void;
  onWeaknessUpdated?: () => void;
  onTakeawaysChanged?: () => void;
  showRedo?: boolean;
  redoing?: boolean;
  onRedo?: () => void;
  highlightedMsgId?: string | null;
  onJumpToEvidence?: (target: EvidenceTarget) => void;
}

export function ExaminerPane({
  visible,
  data,
  isDrill,
  isCompleted,
  isPaused,
  busy,
  rightTab,
  setRightTab,
  answerInput,
  onAnswerChange,
  sendingAnswer,
  evaluating,
  completing,
  hintLoading,
  progress,
  onHint,
  onSendAnswer,
  onEvaluate,
  onComplete,
  onWeaknessUpdated,
  onTakeawaysChanged,
  showRedo = false,
  redoing = false,
  onRedo,
  highlightedMsgId = null,
  onJumpToEvidence,
}: ExaminerPaneProps) {
  const { t } = useLocale();
  const { assistantStatus } = usePrivacyPolicy();
  const helpId = React.useId();
  const thread = useRef<HTMLDivElement>(null);
  const lastMessage = data.messages.at(-1)?.id;
  useEffect(() => {
    if (thread.current && !highlightedMsgId) {
      thread.current.scrollTop = thread.current.scrollHeight;
    }
  }, [lastMessage, rightTab, highlightedMsgId]);

  const { session, snapshot } = data;
  const stage = isPaused ? session.pausedFromStage : session.stage;
  const asking = stage === "CODING";
  const canSubmitAnswer = asking && Boolean(answerInput.trim());
  const showHelp = asking && assistantStatus.mode === "online";
  const placeholder = asking ? t("arena.askPlaceholder") : "Answer follow-up probe or explain complexity...";
  const ready = isCompleted || stage === "GUIDED_REVIEW" || stage === "DEBRIEF";
  const canReview = ready || session.mode === "learning" || !!data.latestRun ||
    data.messages.some(message => message.role === "user" && !isCodingQuestion(message));
  const reviewing = canReview && rightTab === "debrief";

  return (
    <section className="examiner-pane flex w-[28%] min-w-[270px] max-w-[420px] flex-col border-l border-border-subtle bg-surface min-h-0">
      <div
        inert={busy}
        className="flex shrink-0 items-center justify-between border-b border-border-subtle bg-canvas/50 px-1"
      >
        <div className="flex">
          <button
            type="button"
            onClick={() => setRightTab("examiner")}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              rightTab === "examiner"
                ? "border-accent text-fg-primary"
                : "border-transparent text-fg-muted hover:text-fg-secondary"
            }`}
          >
            <MessageSquare className="h-3 w-3" />
            {t("arena.examiner")}
          </button>
          <button
            type="button"
            disabled={!canReview}
            onClick={() => setRightTab("debrief")}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              rightTab === "debrief"
                ? "border-accent text-fg-primary"
                : "border-transparent text-fg-muted hover:text-fg-secondary"
            }`}
          >
            <ClipboardCheck className="h-3 w-3" />
            {t("arena.debrief")}
          </button>
        </div>
      </div>

      <AssistantProgress {...progress} />
      {!reviewing ? (
        <div inert={busy} className="flex flex-1 min-h-0 flex-col">
          {/* Hint Buttons */}
          {!isCompleted && stage !== "DEBRIEF" ? (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-border-subtle bg-elevated/30 px-3 py-2 shrink-0">
              <Lightbulb className="h-3.5 w-3.5 text-warn mr-0.5" />
              {(
                [
                  ["intuition", "Intuition"],
                  ["key_api", "Key API"],
                  ["pseudocode", "Pseudocode"],
                ] as const
              ).map(([tier, label]) => (
                <button
                  key={tier}
                  type="button"
                  disabled={hintLoading !== null || isPaused}
                  onClick={() => onHint(tier)}
                  className="inline-flex items-center gap-1 rounded border border-border-strong bg-canvas px-2 py-1 text-xs text-fg-secondary hover:border-warn/50 hover:text-warn disabled:opacity-50 transition-colors"
                >
                  {hintLoading === tier ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : null}
                  {label}
                </button>
              ))}
            </div>
          ) : null}

          {/* Message thread */}
          <div ref={thread} data-testid="examiner-thread" className="min-h-0 flex-1 overscroll-contain overflow-y-auto p-3 space-y-3">
            {data.messages.length === 0 ? (
              <p className="flex min-h-full items-center justify-center gap-2 text-center text-xs text-fg-muted">
                <MessageCircleDashed size={16} aria-hidden="true" />
                <span>
                  {session.stage !== "CODING"
                    ? t("arena.noMessages")
                    : shouldOfferFollowUp(snapshot.payload.type)
                      ? t("arena.followUpAfterTests")
                      : t("arena.debriefAfterTests")}
                </span>
              </p>
            ) : (
              data.messages.map((msg) => (
                <div
                  key={msg.id}
                  data-message-id={msg.id}
                  className={`rounded-lg border px-3 py-2.5 text-xs transition-all ${
                    msg.role === "user"
                      ? "ml-4 border-accent/35 bg-accent/10 text-fg-primary"
                      : "mr-2 border-border-subtle bg-canvas text-fg-secondary"
                  } ${highlightedMsgId === msg.id ? "ring-2 ring-accent-cyan border-accent-cyan" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1 font-mono text-xs uppercase tracking-wider text-fg-muted">
                    <span>{msg.role === "user" ? "You" : "Examiner"}</span>
                    {msg.hintTier ? (
                      <span className="text-warn">hint: {msg.hintTier}</span>
                    ) : null}
                  </div>
                  <MarkdownView content={msg.content} />
                </div>
              ))
            )}
          </div>

          {/* Reply Input */}
          {!isCompleted && stage !== "DEBRIEF" ? (
            <form
              onSubmit={e => onSendAnswer(e, asking ? "question" : "answer")}
              className="group relative shrink-0 border-t border-border-subtle bg-canvas/50 p-2.5 space-y-2"
            >
              <textarea
                rows={2}
                value={answerInput}
                disabled={isPaused}
                onChange={(e) => onAnswerChange(e.target.value)}
                onKeyDown={(e) => {
                  if (!e.nativeEvent.isComposing && (e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                aria-label={placeholder}
                aria-describedby={showHelp ? helpId : undefined}
                placeholder={placeholder}
                className="w-full resize-none rounded-md border border-border-subtle bg-surface px-2.5 py-1.5 text-xs text-fg-primary placeholder:text-fg-muted focus:border-accent-focus focus:outline-none"
              />
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  disabled={isPaused || sendingAnswer || (!canSubmitAnswer && !canReview)}
                  onClick={() => canSubmitAnswer ? onSendAnswer(undefined, "answer") : setRightTab("debrief")}
                  className="text-xs text-accent-hover hover:underline"
                >
                  {canSubmitAnswer ? t("arena.submitAnswer") : t("arena.goToDebrief")}
                </button>
                <button
                  type="submit"
                  disabled={isPaused || sendingAnswer || !answerInput.trim()}
                  aria-describedby={showHelp ? helpId : undefined}
                  className={session.stage === "FOLLOW_UP" ? "main-tool" : "reply-tool peer"}
                >
                  {sendingAnswer ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Send className="h-3 w-3" />
                  )}
                  {asking ? t("arena.ask") : t("arena.reply")}
                </button>
                {showHelp && (
                  <span role="tooltip" id={helpId}
                    className="pointer-events-none absolute bottom-full right-2 hidden rounded border border-border-strong bg-elevated px-2 py-1 text-xs text-fg-primary shadow peer-hover:block peer-focus-visible:block group-has-[textarea:focus]:block">
                    {t("arena.askHelp")}
                  </span>
                )}
              </div>
            </form>
          ) : null}
        </div>
      ) : null}
      {canReview && (
        <div hidden={!reviewing} inert={busy || isPaused || !reviewing} className="min-h-0 flex-1 overflow-y-auto p-3">
          <DebriefPanel
            key={session.id}
            showCompletionCard={visible && reviewing}
            reviewReady={ready}
            assistLevel={assessmentAssistLevel(session)}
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
            latestRun={data.latestRun}
            latestRunObservationId={data.latestRunObservationId}
            solutionExposed={session.solutionExposed}
            completionSummary={data.completionSummary}
            fallbackRoute={isDrill ? "/drills" : "/coding"}
            fallbackLabel={isDrill ? "Browse Drills" : "Browse Coding Arena"}
            weaknesses={data.weaknesses}
            drillMatches={data.drillMatches}
            knownSkillIds={data.knownSkillIds}
            cardId={data.card.id}
            sessionId={session.id}
            skillIds={data.card.skillIds}
            takeaways={data.takeaways}
            onTakeawaysChanged={onTakeawaysChanged}
            onWeaknessUpdated={onWeaknessUpdated}
            onEvaluate={onEvaluate}
            onComplete={onComplete}
            showRedo={showRedo}
            redoing={redoing}
            onRedo={onRedo}
            onJumpToEvidence={onJumpToEvidence}
          />
        </div>
      )}
    </section>
  );
}
