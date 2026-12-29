"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import type { AssistLevel } from "@/core/contracts";
import { apiPost } from "@/components/lib/api-client";
import { usePracticeSession } from "@/components/lib/usePracticeSession";
import { CodeEditor } from "@/components/editor/CodeEditor";
import { CheatsheetDrawer } from "@/components/coding/CheatsheetDrawer";
import { CodingToolbar } from "./CodingToolbar";
import { ExaminerPane } from "./ExaminerPane";
import { EditorOnboardingBanner } from "./EditorOnboardingBanner";
import { PreCodingAlignmentStrip } from "./PreCodingAlignmentStrip";
import { ProblemPanel, type ProblemTab } from "./ProblemPanel";
import { type ScratchpadState } from "./ScratchpadPanel";
import { buildDefaultScratchpadSnippet } from "./scratchpad-snippet";
import {
  readEditorOnboardingState,
  resolveEffectiveVimEnabled,
  shouldShowEditorOnboarding,
  writeEditorOnboardingState,
  type EditorOnboardingState,
} from "./editor-preferences";

export function CodingArenaView({
  sessionId,
  variant = "coding",
}: {
  sessionId: string;
  variant?: "coding" | "drill";
}) {
  const isDrill = variant === "drill";
  const {
    data, draft, edit, command, error, loading, busy, progress, elapsedSeconds,
    savingDraft, lastSavedAt, running, sending: sendingAnswer, evaluating,
    completing, hintLoading, submit: handleSendAnswer, handlePauseResume,
    handleHint, handleEvaluate, handleComplete,
  } = usePracticeSession(sessionId);
  const { draftCode: code, draftAnswer: answerInput, assistLevel } = draft;

  const [onboardingHydrated, setOnboardingHydrated] = useState(false);
  const [onboardingState, setOnboardingState] =
    useState<EditorOnboardingState | null>(null);
  const [vimEnabled, setVimEnabled] = useState(false);
  const vimOverrideSessionRef = useRef<string | null>(null);
  const vimInitializedSessionRef = useRef<string | null>(null);
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);
  const [leftTab, setLeftTab] = useState<ProblemTab>("problem");
  const [rightTab, setRightTab] = useState<"examiner" | "debrief">("examiner");
  const [giveUpModalOpen, setGiveUpModalOpen] = useState(false);
  const scratchpadInitializedForRef = useRef<string | null>(null);
  const [scratchpad, setScratchpad] = useState<ScratchpadState>({
    open: false,
    snippet: "",
    result: null,
    reqError: null,
  });

  useEffect(() => {
    setOnboardingState(readEditorOnboardingState());
    setOnboardingHydrated(true);
  }, []);

  useEffect(() => {
    if (!data || !onboardingHydrated) return;
    const sid = data.session.id;
    // Respect explicit user choice (Save Preference / Dismiss / VIM toggle) for this session.
    if (vimOverrideSessionRef.current === sid) return;
    if (vimInitializedSessionRef.current === sid) return;
    vimInitializedSessionRef.current = sid;
    setVimEnabled(
      resolveEffectiveVimEnabled({
        onboardingState,
        onboardingHydrated,
        sessionVimEnabled: data.vimEnabled,
      }),
    );
  }, [data, onboardingHydrated, onboardingState]);

  useEffect(() => {
    if (!data) return;
    const sid = data.session.id;
    if (scratchpadInitializedForRef.current === sid) return;
    scratchpadInitializedForRef.current = sid;
    setScratchpad({
      open: false,
      snippet: buildDefaultScratchpadSnippet({
        entrypoint: data.snapshot.payload.entrypoint,
        fixtures: data.snapshot.payload.fixtures,
      }),
      result: null,
      reqError: null,
    });
  }, [data]);

  const stage = data?.session.stage;
  useEffect(() => {
    if (stage === "DEBRIEF" || stage === "COMPLETED" || stage === "GUIDED_REVIEW") {
      setRightTab("debrief");
    }
  }, [stage]);

  function handleAssistChange(nextLevel: AssistLevel) {
    if (nextLevel === "L3") setCheatsheetOpen(false);
    edit({ assistLevel: nextLevel });
  }

  function persistOnboarding(
    prefs: { vimEnabled: boolean; defaultAssistLevel: AssistLevel },
    applyAssistToSession: boolean,
  ) {
    if (data) vimOverrideSessionRef.current = data.session.id;
    const saved = writeEditorOnboardingState(prefs);
    setOnboardingState(saved);
    setVimEnabled(prefs.vimEnabled);
    if (applyAssistToSession) handleAssistChange(prefs.defaultAssistLevel);
    void apiPost("/api/settings", {
      vimEnabled: prefs.vimEnabled,
      defaultAssistLevel: prefs.defaultAssistLevel,
    }).catch(() => {
      // ignore persistence failure; local preference is already saved
    });
  }

  function handleToggleVim() {
    if (data) vimOverrideSessionRef.current = data.session.id;
    setVimEnabled((v) => !v);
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
  const showOnboarding =
    onboardingHydrated && shouldShowEditorOnboarding(onboardingState) && !isCompleted;

  return (
    <div className="flex flex-1 flex-col min-h-0 h-[calc(100vh-3rem)]">
      <CodingToolbar
        title={snapshot.payload.title}
        difficulty={snapshot.payload.difficulty}
        session={session}
        isDrill={isDrill}
        isCompleted={isCompleted}
        isPaused={isPaused}
        isLearning={isLearning}
        busy={busy}
        running={running}
        assistLevel={assistLevel}
        vimEnabled={vimEnabled}
        elapsedSeconds={elapsedSeconds}
        remainingSeconds={remainingSeconds}
        savingDraft={savingDraft}
        lastSavedAt={lastSavedAt}
        cheatsheetOpen={cheatsheetOpen}
        onAssistChange={handleAssistChange}
        onToggleVim={handleToggleVim}
        onPauseResume={() => void handlePauseResume()}
        onToggleCheatsheet={() => setCheatsheetOpen((v) => !v)}
        onRun={() => void handleRun()}
      />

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
            code={code}
            scratchpad={scratchpad}
            onScratchpadChange={(patch) =>
              setScratchpad((prev) => ({ ...prev, ...patch }))
            }
            onScratchpadReset={() =>
              setScratchpad((prev) => ({
                ...prev,
                snippet: buildDefaultScratchpadSnippet({
                  entrypoint: data.snapshot.payload.entrypoint,
                  fixtures: data.snapshot.payload.fixtures,
                }),
                result: null,
                reqError: null,
              }))
            }
            leftTab={leftTab}
            setLeftTab={setLeftTab}
            onReveal={() =>
              isLearning ? void handleGiveUp() : setGiveUpModalOpen(true)
            }
          />
        </div>

        {/* Center Pane: Onboarding + Pre-Coding Alignment + CodeMirror 6 */}
        <section className="flex flex-1 min-w-0 flex-col bg-[#0d0d10]">
          {showOnboarding ? (
            <EditorOnboardingBanner
              initialAssistLevel={assistLevel}
              onApply={(prefs) => persistOnboarding(prefs, true)}
              onDismiss={(prefs) => persistOnboarding(prefs, false)}
            />
          ) : null}
          <PreCodingAlignmentStrip
            sessionId={session.id}
            readOnly={isCompleted || isPaused}
          />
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

        <ExaminerPane
          data={data}
          isDrill={isDrill}
          isCompleted={isCompleted}
          isPaused={isPaused}
          busy={busy}
          rightTab={rightTab}
          setRightTab={setRightTab}
          answerInput={answerInput}
          onAnswerChange={(draftAnswer) => edit({ draftAnswer })}
          sendingAnswer={sendingAnswer}
          evaluating={evaluating}
          completing={completing}
          hintLoading={hintLoading}
          progress={progress}
          onHint={(tier) => void handleHint(tier)}
          onSendAnswer={(e) => void handleSendAnswer(e)}
          onEvaluate={(preferManual) => void handleEvaluate(preferManual)}
          onComplete={(rating, manual) => void handleComplete(rating, manual)}
        />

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
