"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Lightbulb,
  Loader2,
  MessageSquare,
  Pause,
  Play,
  Send,
  ClipboardCheck,
} from "lucide-react";
import type { AssistLevel } from "@/core/contracts";
import { apiPost } from "@/components/lib/api-client";
import { formatDuration, formatStageLabel } from "@/components/lib/ui-types";
import { AssistLevelMeta, DifficultyBadge } from "@/components/ui/Badges";
import { MarkdownView } from "@/components/ui/MarkdownView";
import { CodeEditor } from "@/components/editor/CodeEditor";
import { CheatsheetDrawer } from "@/components/coding/CheatsheetDrawer";
import { DebriefPanel } from "@/components/coding/DebriefPanel";

import { AssistantProgress } from "@/components/lib/AssistantProgress";
import { usePracticeSession } from "@/components/lib/usePracticeSession";
import { ProblemPanel, type ProblemTab } from "./ProblemPanel";

export function CodingArenaView({
  sessionId,
  variant = "coding",
}: {
  sessionId: string;
  variant?: "coding" | "drill";
}) {
  const isDrill = variant === "drill";
  const {
    data, draft, edit, command, error, loading, busy, progress, elapsedSeconds, savingDraft,
    lastSavedAt, running, sending: sendingAnswer, evaluating, completing, hintLoading,
    submit: handleSendAnswer, handlePauseResume, handleHint, handleEvaluate, handleComplete,
  } = usePracticeSession(sessionId);
  const { draftCode: code, draftAnswer: answerInput, assistLevel } = draft;
  const [vimEnabled, setVimEnabled] = useState(true);
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);
  const [leftTab, setLeftTab] = useState<ProblemTab>("problem");
  const [rightTab, setRightTab] = useState<"examiner" | "debrief">("examiner");
  const [giveUpModalOpen, setGiveUpModalOpen] = useState(false);

  useEffect(() => {
    if (data) setVimEnabled(data.vimEnabled);
  }, [data?.vimEnabled]);

  const thread = useRef<HTMLDivElement>(null);
  const lastMessage = data?.messages.at(-1)?.id;
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [lastMessage, rightTab]);

  const stage = data?.session.stage;
  useEffect(() => {
    if (stage === "DEBRIEF" || stage === "COMPLETED" || stage === "GUIDED_REVIEW") {
      setRightTab("debrief");
    }
  }, [stage]);

  function handleAssistChange(assistLevel: AssistLevel) {
    if (assistLevel === "L3") setCheatsheetOpen(false);
    edit({ assistLevel });
  }

  async function handleRun() {
    setLeftTab("tests");
    const result = await command("run", { code });
    if (result?.session.stage === "FOLLOW_UP") setRightTab("examiner");
  }

  async function handleGiveUp() {
    setGiveUpModalOpen(false);
    if (await command("give-up")) setLeftTab("solution");
  }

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

  if (loading && !data) {
    return (
      <div className="flex flex-1 items-center justify-center py-24 text-sm text-fg-muted">
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
        Loading workspace...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-lg py-20 px-6 text-center space-y-3">
        <p className="text-sm text-fail">{error ?? "Session not found"}</p>
        <Link
          href={isDrill ? "/drills" : "/coding"}
          className="inline-flex items-center gap-1.5 text-xs text-accent-hover hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to picker
        </Link>
      </div>
    );
  }

  const { session, snapshot } = data;
  const isCompleted = session.stage === "COMPLETED";
  const isPaused = session.stage === "PAUSED";
  const isLearning = session.mode === "learning";
  const budgetSeconds = (isDrill ? 3 : snapshot.payload.time_budget_min) * 60;
  const remainingSeconds = Math.max(0, budgetSeconds - elapsedSeconds);

  return (
    <div className="flex flex-1 flex-col min-h-0 h-[calc(100vh-3rem)]">
      {/* Top Arena Toolbar */}
      <div inert={busy} className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface px-3 py-1.5 shrink-0">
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
              {snapshot.payload.title}
            </h1>
            <DifficultyBadge difficulty={snapshot.payload.difficulty} />
            <span
              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                isLearning
                  ? "border-info/35 bg-info/10 text-info"
                  : "border-accent/35 bg-accent/10 text-accent-hover"
              }`}
            >
              {session.mode}
            </span>
            <span className="rounded border border-border-subtle bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-fg-secondary">
              {formatStageLabel(session.stage)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Hot-swappable L1 / L2 / L3 Training Wheels */}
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
                  onClick={() => void handleAssistChange(lvl)}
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

          {/* Vim toggle */}
          <button
            type="button"
            onClick={() => setVimEnabled((v) => !v)}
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
              onClick={() => void handlePauseResume()}
              className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-elevated px-2 py-1 text-xs text-fg-secondary hover:bg-hover hover:text-fg-primary"
            >
              {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              <span className="hidden sm:inline">{isPaused ? "Resume" : "Pause"}</span>
            </button>
          ) : null}

          {/* Cheatsheet toggle */}
          <button
            type="button"
            onClick={() => setCheatsheetOpen((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition-colors ${
              cheatsheetOpen
                ? "border-accent-cyan/40 bg-accent-cyan/15 text-accent-cyan"
                : "border-border-subtle bg-elevated text-fg-secondary hover:text-fg-primary"
            }`}
          >
            <BookOpen className="h-3 w-3" />
            <span className="hidden md:inline">Cheatsheet</span>
          </button>

          {/* Run Code button (EXPLICIT user action only) */}
          <button
            type="button"
            disabled={running || isCompleted || isPaused}
            onClick={() => void handleRun()}
            className="inline-flex items-center gap-1.5 rounded-md bg-pass px-3 py-1 text-xs font-semibold text-canvas hover:bg-pass/90 disabled:opacity-50 transition-colors"
          >
            {running ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            Run Code
          </button>
        </div>
      </div>

      {error ? (
        <div className="shrink-0 border-b border-fail/35 bg-fail/10 px-4 py-1.5 text-xs text-fail">
          {error}
        </div>
      ) : null}

      {/* Main Split-Pane Workspace */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <div className="contents" inert={busy}>
          <ProblemPanel
            data={data}
            leftTab={leftTab}
            setLeftTab={setLeftTab}
            onReveal={() => isLearning ? void handleGiveUp() : setGiveUpModalOpen(true)}
          />
        </div>

        {/* Center Pane: CodeMirror 6 + Vim Editor */}
        <section className="flex flex-1 min-w-0 flex-col bg-[#0d0d10]">
          <CodeEditor
            value={code}
            onChange={(draftCode) => edit({ draftCode })}
            assistLevel={assistLevel}
            vimEnabled={vimEnabled}
            readOnly={isCompleted || isPaused || busy}
            onRun={() => void handleRun()}
            className="flex-1 min-h-0"
          />
        </section>

        {/* Right Pane: Examiner & Debrief */}
        <section className="flex w-[28%] min-w-[270px] max-w-[420px] flex-col border-l border-border-subtle bg-surface min-h-0">
          <div inert={busy} className="flex shrink-0 items-center justify-between border-b border-border-subtle bg-canvas/50 px-1">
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
                Examiner
              </button>
              <button
                type="button"
                onClick={() => setRightTab("debrief")}
                className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                  rightTab === "debrief"
                    ? "border-accent text-fg-primary"
                    : "border-transparent text-fg-muted hover:text-fg-secondary"
                }`}
              >
                <ClipboardCheck className="h-3 w-3" />
                Debrief
              </button>
            </div>
          </div>

          <AssistantProgress {...progress} />
          {rightTab === "examiner" ? (
            <div inert={busy} className="flex flex-1 min-h-0 flex-col">
              {/* Hint Buttons */}
              {!isCompleted ? (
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
                      onClick={() => void handleHint(tier)}
                      className="inline-flex items-center gap-1 rounded border border-border-strong bg-canvas px-2 py-1 text-[11px] text-fg-secondary hover:border-warn/50 hover:text-warn disabled:opacity-50 transition-colors"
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
              <div ref={thread} className="min-h-0 flex-1 overflow-y-auto p-3 space-y-3">
                {data.messages.length === 0 ? (
                  <div className="rounded-lg border border-border-subtle bg-canvas/60 p-4 text-xs text-fg-muted leading-relaxed">
                    Examiner stays quiet while you code. Request a progressive hint above,
                    or click <span className="text-pass font-medium">Run Code</span> —
                    {isDrill
                      ? " drills go straight to debrief without mandatory follow-up."
                      : " upon AC, the Examiner will initiate 1–2 targeted follow-up probes."}
                  </div>
                ) : (
                  data.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-lg border px-3 py-2.5 text-xs ${
                        msg.role === "user"
                          ? "ml-4 border-accent/35 bg-accent/10 text-fg-primary"
                          : "mr-2 border-border-subtle bg-canvas text-fg-secondary"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1 font-mono text-[10px] uppercase tracking-wider text-fg-muted">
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
              {!isCompleted ? (
                <form
                  onSubmit={(e) => void handleSendAnswer(e)}
                  className="shrink-0 border-t border-border-subtle bg-canvas/50 p-2.5 space-y-2"
                >
                  <textarea
                    rows={2}
                    value={answerInput}
                    disabled={isPaused}
                    onChange={(e) => edit({ draftAnswer: e.target.value })}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                        e.preventDefault();
                        void handleSendAnswer();
                      }
                    }}
                    placeholder="Answer follow-up probe or explain complexity..."
                    className="w-full resize-none rounded-md border border-border-subtle bg-surface px-2.5 py-1.5 text-xs text-fg-primary placeholder:text-fg-muted focus:border-accent focus:outline-none"
                  />
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setRightTab("debrief")}
                      className="text-[11px] text-accent-hover hover:underline"
                    >
                      Go to Debrief →
                    </button>
                    <button
                      type="submit"
                      disabled={isPaused || sendingAnswer || !answerInput.trim()}
                      className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
                    >
                      {sendingAnswer ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Send className="h-3 w-3" />
                      )}
                      Reply
                    </button>
                  </div>
                </form>
              ) : null}
            </div>
          ) : (
            <div inert={busy} className="min-h-0 flex-1 overflow-y-auto p-3">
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
          )}
        </section>

        {/* Instrumented Cheatsheet Drawer */}
        <CheatsheetDrawer
          open={cheatsheetOpen}
          onClose={() => setCheatsheetOpen(false)}
          cheatsheets={data.cheatsheets}
          referencedIds={snapshot.payload.cheatsheet_refs}
          assistLevel={assistLevel}
          onLookup={(id, title) => void handleCheatsheetLookup(id, title)}
        />
      </div>

      {/* Practice-mode Give Up Confirmation */}
      {giveUpModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-xl border border-border-strong bg-surface p-5 space-y-4">
            <h3 className="text-sm font-semibold text-fg-primary">
              Reveal reference solution?
            </h3>
            <p className="text-xs text-fg-secondary leading-relaxed">
              In <span className="font-semibold text-accent-hover">Practice</span> mode,
              giving up logs <span className="font-mono text-warn">solution_reveal</span>{" "}
              and transitions to Guided Review.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGiveUpModalOpen(false)}
                className="rounded-md border border-border-strong bg-elevated px-3 py-1.5 text-xs text-fg-secondary hover:text-fg-primary"
              >
                Keep trying
              </button>
              <button
                type="button"
                onClick={() => void handleGiveUp()}
                className="rounded-md bg-warn px-3 py-1.5 text-xs font-semibold text-canvas hover:bg-warn/90"
              >
                Give Up &amp; Reveal
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
