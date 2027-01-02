"use client";
// @see doc/subsystems/web-arenas.md

import React, { useCallback, useEffect, useRef, useState } from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import type { AssistLevel, RunnerResult } from "@/core/contracts";
import { shouldOfferRedoSession } from "@/core/session";
import { apiPost } from "@/components/lib/api-client";
import { usePracticeSession } from "@/components/lib/usePracticeSession";
import { useStartRelatedSession } from "@/components/lib/useStartRelatedSession";
import { CodeEditor } from "@/components/editor/CodeEditor";
import { CheatsheetDrawer } from "@/components/coding/CheatsheetDrawer";
import { canRunCode, CodingToolbar } from "./CodingToolbar";
import { PaneResizer, usePaneSizes } from "@/components/ui/ResizablePanes";
import { ExaminerPane } from "./ExaminerPane";
import { EditorOnboardingBanner } from "./EditorOnboardingBanner";
import { PreCodingAlignmentStrip } from "./PreCodingAlignmentStrip";
import { GiveUpModal } from "@/components/coding/GiveUpModal";
import type { EvidenceTarget } from "@/components/coding/evidence-labels";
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
  const router=useRouter();
  const [focus,setFocus]=useState(false);
  const isDrill = variant === "drill";
  const backHref = isDrill ? "/drills" : "/coding";
  const {
    saveBeforeLeaving,data, draft, edit, command, error, loading, busy, progress, elapsedSeconds,
    savingDraft, lastSavedAt, running, sending: sendingAnswer, evaluating,
    completing, hintLoading, submit: handleSendAnswer, handlePauseResume,
    handleHint, handleEvaluate, handleComplete, refresh, refreshTakeaways,
  } = usePracticeSession(sessionId);
  const { draftCode: code, draftAnswer: answerInput, assistLevel } = draft;

  const [onboardingHydrated, setOnboardingHydrated] = useState(false);
  const [onboardingState, setOnboardingState] =
    useState<EditorOnboardingState | null>(null);
  const [vimEnabled, setVimEnabled] = useState(false);
  const vimOverrideSessionRef = useRef<string | null>(null);
  const vimInitializedSessionRef = useRef<string | null>(null);
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);
  const [problemOpen, setProblemOpen] = useState(true);
  const examinerVisible = !focus && !cheatsheetOpen;
  const rightOpen = examinerVisible || cheatsheetOpen;
  const panes = usePaneSizes(problemOpen, rightOpen);
  const [leftTab, setLeftTab] = useState<ProblemTab>("problem");
  const [rightTab, setRightTab] = useState<"examiner" | "debrief">("examiner");
  const [giveUpModalOpen, setGiveUpModalOpen] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [inspectedRun, setInspectedRun] = useState<{ runNumber: number; result: RunnerResult } | null>(null);
  const [highlightRun, setHighlightRun] = useState(false);
  const scratchpadInitializedForRef = useRef<string | null>(null);
  const [scratchpad, setScratchpad] = useState<ScratchpadState>({
    open: false,
    snippet: "",
    activeRun: null,
    result: null,
    reqError: null,
  });
  const { starting: redoing, startError, startRedoSession } =
    useStartRelatedSession(data?.session, data?.snapshot.payload.type);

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
      activeRun: null,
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
    if (stage !== "CODING") {setFocus(false);setCheatsheetOpen(false);}
    if (stage === "DEBRIEF" || stage === "COMPLETED" || stage === "GUIDED_REVIEW") {
      setRightTab("debrief");
    }
  }, [stage]);

  function handleAssistChange(nextLevel: AssistLevel) {
    if (nextLevel === "L3") setCheatsheetOpen(false);
    edit({ assistLevel: nextLevel });
  }

  async function persistOnboarding(
    prefs: { vimEnabled: boolean; defaultAssistLevel: AssistLevel },
  ) {
    await apiPost("/api/settings", prefs);
    if (data) vimOverrideSessionRef.current = data.session.id;
    const saved = writeEditorOnboardingState(prefs);
    setOnboardingState(saved);
    setVimEnabled(prefs.vimEnabled);
    handleAssistChange(prefs.defaultAssistLevel);
  }

  function dismissOnboarding() {
    // Only mark the banner seen on this device. Discard all unsaved selections.
    setOnboardingState(writeEditorOnboardingState({ vimEnabled, defaultAssistLevel: assistLevel }));
  }

  function handleToggleVim() {
    if (data) vimOverrideSessionRef.current = data.session.id;
    setVimEnabled((v) => !v);
  }

  const handleJumpToEvidence = useCallback((target: EvidenceTarget) => {
    setFocus(false);
    setCheatsheetOpen(false);
    if (target.kind === "message") {
      setRightTab("examiner");
      setHighlightedMsgId(target.id);
      window.setTimeout(() => {
        document.querySelector(`[data-message-id="${CSS.escape(target.id)}"]`)
          ?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center" });
      }, 60);
      window.setTimeout(() => setHighlightedMsgId((cur) => (cur === target.id ? null : cur)), 2400);
    } else if (target.kind === "run") {
      setProblemOpen(true);
      setLeftTab("tests");
      setInspectedRun(target.runnerResult ? { runNumber: target.runNumber, result: target.runnerResult } : null);
      setHighlightRun(true);
      window.setTimeout(() => {
        document.querySelector('[data-evidence-run="true"]')
          ?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center" });
      }, 60);
      window.setTimeout(() => setHighlightRun(false), 2400);
    }
  }, []);

  async function handleRun() {
    if (busy || !canRunCode(stage)) return;
    setProblemOpen(true);
    setInspectedRun(null);
    setLeftTab("tests");
    const result = await command("run", { code });
    if (result?.session.stage === "FOLLOW_UP") setRightTab("examiner");
    if (result?.session.stage === "DEBRIEF") setRightTab("debrief");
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
        <button className="action" onClick={()=>window.location.reload()}>Retry</button>
        <Link
          href={backHref}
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
  const displayError = error ?? startError;
  const budgetSeconds = snapshot.payload.time_budget_min * 60;
  const remainingSeconds = Math.max(0, budgetSeconds - elapsedSeconds);
  const showOnboarding =
    onboardingHydrated && shouldShowEditorOnboarding(onboardingState) && stage === "CODING";

  return (
    <div className="coding-workspace flex h-screen max-h-screen shrink-0 flex-col overflow-hidden">
      <CodingToolbar
        problemOpen={problemOpen}
        onProblemToggle={() => setProblemOpen((open) => !open)}
        focus={focus}
        onFocusToggle={stage==="CODING"?()=>{setFocus(!focus);setCheatsheetOpen(false);}:undefined}
        onBack={async path=>{if(await saveBeforeLeaving())router.push(path);}}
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

      {displayError ? (
        <div role="alert" className="max-h-24 overflow-auto break-words shrink-0 border-b border-fail/35 bg-fail/10 px-4 py-1.5 text-xs text-fail">
          {displayError}
        </div>
      ) : null}

      {isPaused && <p className="paused-line">{session.mode==="learning"?"Learning":"Practice"} paused. Resume to edit your draft.</p>}
      <div ref={panes.setContainer} style={panes.style} className="coding-panes flex flex-1 min-h-0 overflow-hidden">
        <div className={problemOpen ? "contents" : "hidden"} inert={busy}>
          <ProblemPanel
            visible={problemOpen}
            data={data}
            code={code}
            scratchpad={scratchpad}
            onScratchpadChange={setScratchpad}
            onScratchpadReset={() =>
              setScratchpad((prev) => ({
                ...prev,
                activeRun: null,
                snippet: buildDefaultScratchpadSnippet({
                  entrypoint: data.snapshot.payload.entrypoint,
                  fixtures: data.snapshot.payload.fixtures,
                }),
                result: null,
                reqError: null,
              }))
            }
            leftTab={leftTab}
            setLeftTab={async tab => {
              // Reading the reference in Learning keeps the editor open, but it
              // changes whether a future variation can count as unseen.
              if (tab === "solution" && isLearning && !isCompleted && !session.solutionExposed) {
                if (!await command("observe", { eventType: "solution_reveal" })) return;
              }
              setLeftTab(tab);
            }}
            onRequestGiveUp={() => setGiveUpModalOpen(true)}
            inspectedRun={inspectedRun}
            onClearInspectedRun={() => setInspectedRun(null)}
            highlightRun={highlightRun}
          />
        </div>
        {problemOpen && <PaneResizer {...panes.handleProps("left")} />}

        {/* Center Pane: Onboarding + Pre-Coding Alignment + CodeMirror 6 */}
        <section className="flex flex-1 min-w-0 flex-col bg-[#0d0d10]">
          <div className="editor-extras">
          {showOnboarding ? (
            <EditorOnboardingBanner
              initialAssistLevel={assistLevel}
              initialVimEnabled={vimEnabled}
              onApply={persistOnboarding}
              onDismiss={dismissOnboarding}
            />
          ) : null}
          <PreCodingAlignmentStrip
            sessionId={session.id}
            cardType={snapshot.payload.type}
            domain={snapshot.payload.domain}
            learning={isLearning}
            fixtures={snapshot.payload.fixtures}
            readOnly={isCompleted || isPaused}
          />
          </div>
          <CodeEditor
            value={code}
            onChange={(draftCode) => edit({ draftCode })}
            assistLevel={assistLevel}
            vimEnabled={vimEnabled}
            readOnly={!canRunCode(stage) || busy}
            onRun={canRunCode(stage) ? () => void handleRun() : undefined}
            className="flex-1 min-h-0"
          />
        </section>

        {rightOpen && <PaneResizer {...panes.handleProps("right")} />}
        <div className={examinerVisible ? "contents" : "hidden"}>
        <ExaminerPane
          visible={examinerVisible}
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
          onComplete={(rating, manual, enroll) => void handleComplete(rating, manual, enroll)}
          onWeaknessUpdated={() => void refresh()}
          onTakeawaysChanged={() => void refreshTakeaways()}
          showRedo={canRedo}
          redoing={redoing}
          onRedo={() => void startRedoSession()}
          highlightedMsgId={highlightedMsgId}
          onJumpToEvidence={handleJumpToEvidence}
        />

        </div>
        <CheatsheetDrawer
          open={cheatsheetOpen}
          onClose={() => setCheatsheetOpen(false)}
          cheatsheets={data.cheatsheets}
          referencedIds={snapshot.payload.cheatsheet_refs}
          assistLevel={assistLevel}
          onLookup={(id, title) => { if (!isCompleted) void handleCheatsheetLookup(id, title); }}
        />
      </div>

      <GiveUpModal
        open={giveUpModalOpen}
        onCancel={() => setGiveUpModalOpen(false)}
        onConfirm={() => void handleGiveUp()}
      />
    </div>
  );
}
