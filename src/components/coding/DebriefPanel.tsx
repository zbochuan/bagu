"use client";
// @see doc/subsystems/web-arenas.md

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PracticeNavigation } from "@/components/lib/practice-navigation";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Loader2, Sparkles } from "lucide-react";
import type { AssistantStatus } from "@/core/assistant-status";
import { usePrivacyPolicy } from "@/components/layout/AppShell";
import type {
  AssessmentRecord,
  AssessmentVerdict,
  DebriefSummary,
  ExaminerMessageRecord,
  FsrsRating,
  ObservationRecord,
  PersonalTakeawayRecord,
  RubricCriterion,
  RunnerResult,
  SessionMode,
  WeaknessEnrollment,
  WeaknessItemRecord,
} from "@/core/contracts";
import {
  computeDeterministicPrefills,
  extractAssistanceTags,
  type ExpressionAnalysis,
} from "@/core/assessment";
import { useLocale } from "@/components/lib/i18n";
import type { CompletionSummary, SessionDetailData } from "@/components/lib/ui-types";
import {
  classifyWeaknessCandidates,
  type DrillMatchInfo,
} from "@/components/lib/weakness-helpers";

import { CompletionCard } from "./CompletionCard";
import { DebriefChecklist } from "./DebriefChecklist";
import { DebriefFeedbackGrid, DebriefRedoBanner } from "./DebriefFeedbackGrid";
import { PersonalTakeawayInput } from "./PersonalTakeawayInput";
import { buildEvidenceMap, type EvidenceTarget } from "./evidence-labels";
import { RatingPanel, RATING_OPTIONS } from "./RatingPanel";
import { WeaknessFollowUpSection } from "./WeaknessFollowUpSection";

export interface ManualAssessmentDraft {
  criterionId: string;
  verdict: AssessmentVerdict;
  rationale: string;
  evidenceIds: string[];
}

export interface DebriefPanelProps {
  reviewReady?: boolean;
  assistLevel?: "L1" | "L2" | "L3";
  mode: SessionMode;
  rubric: RubricCriterion[];
  debrief: DebriefSummary | null;
  assessments: AssessmentRecord[];
  observations?: ObservationRecord[];
  messages?: ExaminerMessageRecord[];
  fsrsPreview: SessionDetailData["fsrsPreview"];
  suggestedRating: FsrsRating | null;
  isCompleted: boolean;
  showCompletionCard?: boolean;
  userFinalRating: FsrsRating | null;
  evaluating: boolean;
  completing: boolean;
  assistantStatus?: AssistantStatus;
  latestRun?: RunnerResult | null;
  latestRunObservationId?: string | null;
  solutionExposed?: boolean;
  completionSummary?: CompletionSummary | null;
  fallbackRoute?: string;
  fallbackLabel?: string;
  weaknesses?: WeaknessItemRecord[];
  drillMatches?: Record<string, DrillMatchInfo>;
  knownSkillIds?: string[];
  cardId?: string; sessionId?: string | null; skillIds?: string[];
  takeaways?: PersonalTakeawayRecord[]; onTakeawaysChanged?: () => void;
  onWeaknessUpdated?: () => void;
  onEvaluate: (preferManual: boolean) => void;
  onComplete: (
    rating: FsrsRating | null,
    manualAssessments?: ManualAssessmentDraft[],
    enrollWeaknesses?: WeaknessEnrollment[],
  ) => void;
  expressionAnalysis?: ExpressionAnalysis | null;
  showRedo?: boolean;
  redoing?: boolean;
  secondaryFinishAction?: boolean;
  onRedo?: () => void; onJumpToEvidence?: (target: EvidenceTarget) => void;
}

export function DebriefPanel({
  reviewReady = true, assistLevel,
  mode,
  rubric,
  debrief,
  assessments,
  observations = [],
  messages = [],
  fsrsPreview,
  suggestedRating,
  isCompleted,
  showCompletionCard = true,
  userFinalRating,
  evaluating,
  completing,
  assistantStatus: assistantStatusProp,
  latestRun = null,
  latestRunObservationId = null,
  solutionExposed = false,
  completionSummary = null,
  fallbackRoute = "/coding",
  fallbackLabel = "Browse Arenas",
  weaknesses = [],
  drillMatches = {},
  knownSkillIds,
  cardId, sessionId = null, skillIds = [], takeaways = [], onTakeawaysChanged,
  onWeaknessUpdated,
  onEvaluate,
  onComplete,
  expressionAnalysis = null,
  showRedo = false,
  redoing = false, secondaryFinishAction = false,
  onRedo, onJumpToEvidence,
}: DebriefPanelProps) {
  const { assistantStatus: contextAssistantStatus } = usePrivacyPolicy();
  const assistantStatus = assistantStatusProp ?? contextAssistantStatus;
  const confirmRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const guard = React.useContext(PracticeNavigation);
  const aiOnline = assistantStatus.mode === "online";
  const { locale, t } = useLocale();
  const [selection, setSelection] = useState({ rating: userFinalRating, viaShortcut: false });
  const selectedRating = selection.rating;
  useLayoutEffect(() => {
    // Wait for the enabled button and its preview, even when reselecting the same rating.
    if (selection.viaShortcut) confirmRef.current?.focus();
  }, [selection]);
  const [edits, setEdits] = useState<Record<string, ManualAssessmentDraft>>({});
  const [prefillsCleared, setPrefillsCleared] = useState(false);
  const [selectedEnrollSkills, setSelectedEnrollSkills] = useState(() => new Set<string>());
  const [showManualOverrides, setShowManualOverrides] = useState(
    debrief?.evaluatorType !== "llm",
  );

  const learning = mode === "learning";
  const effectiveAssessments = isCompleted ? assessments : debrief?.assessments ?? assessments;

  const evidenceMap = useMemo(
    () => buildEvidenceMap(observations, messages, locale),
    [observations, messages, locale],
  );
  const assistanceUsed = useMemo(
    () => extractAssistanceTags(observations, assistLevel),
    [observations, assistLevel],
  );
  const prefills = useMemo(() => {
    if (isCompleted || debrief?.evaluatorType === "llm" || prefillsCleared) {
      return {};
    }
    return computeDeterministicPrefills({
      rubric,
      latestRun,
      latestRunObservationId,
      assistanceUsed,
      solutionExposed,
      existingAssessments: effectiveAssessments,
    });
  }, [
    isCompleted,
    debrief?.evaluatorType,
    prefillsCleared,
    rubric,
    latestRun,
    latestRunObservationId,
    assistanceUsed,
    solutionExposed,
    effectiveAssessments,
  ]);
  const editedIds = useMemo(() => new Set(Object.keys(edits)), [edits]);

  const manualDrafts = useMemo(
    () =>
      new Map(
        rubric.map(({ id }) => {
          const found = effectiveAssessments.find((a) => a.criterionId === id);
          const prefill = prefills[id];
          const base: ManualAssessmentDraft = prefill
            ? {
                criterionId: id,
                verdict: prefill.verdict,
                rationale: prefill.rationale,
                evidenceIds: prefill.evidenceIds,
              }
            : {
                criterionId: id,
                verdict: found?.verdict ?? "unassessed",
                rationale: found?.evaluatorType === "static" ? "" : found?.rationale ?? "",
                evidenceIds: found?.evidenceIds ?? [],
              };
          return [id, isCompleted ? base : edits[id] ?? base];
        }),
      ),
    [rubric, effectiveAssessments, prefills, isCompleted, edits],
  );

  const {
    items: enrollableItems,
    dismissedSkillIds,
    unknownSkillIds,
  } = classifyWeaknessCandidates({
    rubric,
    debrief,
    verdictByCriterionId: manualDrafts,
    drillMatches,
    existingWeaknesses: weaknesses,
    knownSkillIds,
  });

  const debriefKey = debrief
    ? `${debrief.sessionId}:${debrief.evaluatorType}:${debrief.rubricRevision}:${debrief.assessments.map((a) => `${a.id}:${a.verdict}`).join(",")}`
    : "";
  useEffect(() => {
    setEdits({});
    setPrefillsCleared(false);
    setShowManualOverrides(debrief?.evaluatorType !== "llm");
    setSelectedEnrollSkills(new Set());
  }, [debriefKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleEnrollSkill = (skillId: string) => {
    setSelectedEnrollSkills((prev) => {
      const next = new Set(prev);
      if (next.has(skillId)) next.delete(skillId);
      else next.add(skillId);
      return next;
    });
  };

  const requiredUnassessed = rubric.filter((crit) => {
    if (!crit.required) return false;
    const verdict = manualDrafts.get(crit.id)?.verdict;
    return !verdict || verdict === "unassessed";
  });

  const handleConfirm = useCallback(
    (skipRating = false) => {
      const ratingToSave = mode === "learning" || skipRating ? null : selectedRating;
      const hasEditsOrPrefills =
        Object.keys(edits).length > 0 || Object.keys(prefills).length > 0;
      const manualList = hasEditsOrPrefills
        ? Array.from(manualDrafts.values())
        : undefined;
      const enrollList: WeaknessEnrollment[] =
        mode === "learning"
          ? []
          : enrollableItems
              .filter((item) => selectedEnrollSkills.has(item.skillId))
              .map(({ skillId, title, prompt, successCondition, targetCardId }) => ({
                skillId,
                title,
                prompt,
                successCondition,
                targetCardId,
              }));
      onComplete(ratingToSave, manualList, enrollList.length ? enrollList : undefined);
    },
    [mode, selectedRating, edits, prefills, manualDrafts, enrollableItems, selectedEnrollSkills, onComplete],
  );

  useEffect(() => {
    if (!reviewReady || isCompleted || completing || mode !== "practice") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        e.defaultPrevented || e.repeat || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey ||
        document.querySelector("dialog[open], details.options[open]") ||
        !target || !confirmRef.current?.getClientRects().length || confirmRef.current.closest("[inert]") ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
        target.isContentEditable || target.closest('.cm-editor, [role="separator"]')
      ) {
        return;
      }
      const matched = RATING_OPTIONS.find((opt) => opt.key === e.key);
      if (matched) {
        e.preventDefault();
        setSelection({ rating: matched.rating, viaShortcut: true });
        return;
      }
      if (e.key === "Enter" && selectedRating && !target.closest("button, a, summary")) {
        e.preventDefault();
        handleConfirm(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [reviewReady, isCompleted, mode, completing, selectedRating, handleConfirm]);

  const activePrefillCount = Object.keys(prefills).filter((id) => !editedIds.has(id)).length;
  const finishFirst = learning && !isCompleted && !debrief;
  const ratingPanel = (
    <RatingPanel mode={mode} isCompleted={isCompleted} completing={completing}
      suggestedRating={suggestedRating} userFinalRating={userFinalRating}
      debrief={debrief} fsrsPreview={fsrsPreview}
      confirmRef={confirmRef} selectedRating={selectedRating}
      setSelectedRating={rating => setSelection({ rating, viaShortcut: false })}
      secondaryFinishAction={secondaryFinishAction || !reviewReady} handleConfirm={handleConfirm}
    />
  );
  const warnings = (debrief?.warnings ?? []).filter(
    warning => !learning || !warning.startsWith("Incomplete rubric coverage:"),
  );

  return (
    <div className="space-y-4">
      {finishFirst && ratingPanel}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-elevated/50 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-accent-hover" />
          <div>
            <div className="text-xs font-semibold text-fg-primary">
              {t(learning ? "debrief.learningTitle" : "debrief.title")}
            </div>
            <div className="text-xs text-fg-muted">
              {learning ? (finishFirst && !reviewReady && !evaluating && t("debrief.learningOptional"))
                : !reviewReady ? (locale === "zh" ? "选择评估方式将结束作答并打开复盘。" : "Choose an evaluation to end this attempt and open the checklist.") : evaluating
                ? "Auto-evaluating session evidence..."
                : debrief
                  ? `Evaluated via ${debrief.evaluatorType.toUpperCase()} checklist`
                  : t("debrief.emptySubtitle")}
            </div>
          </div>
        </div>
        {!isCompleted ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={evaluating || !aiOnline}
              title={
                aiOnline
                  ? `Evaluate with ${assistantStatus.model ?? assistantStatus.providerName ?? "AI"}`
                  : assistantStatus.reason ?? "No usable model configured"
              }
              onClick={() => onEvaluate(false)}
              className="inline-flex items-center gap-1.5 rounded-md border border-accent/40 bg-accent/15 px-2.5 py-1.5 text-xs font-medium text-accent-hover hover:bg-accent/25 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {evaluating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {aiOnline ? t("debrief.evaluateAi") : `${t("debrief.evaluateAi")} · Offline`}
            </button>
            {!aiOnline ? (
              <Link
                href="/settings"
                onNavigate={async event => {
                  if (!guard?.current) return;
                  event.preventDefault();
                  if (await guard.current()) router.push("/settings");
                }}
                className="text-xs font-medium text-accent-cyan hover:underline whitespace-nowrap"
              >
                Configure model →
              </Link>
            ) : null}
            <button
              type="button"
              disabled={evaluating}
              onClick={() => { setShowManualOverrides(true); onEvaluate(true); }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-elevated px-2.5 py-1.5 text-xs font-medium text-fg-primary hover:bg-hover disabled:opacity-50 transition-colors"
            >
              {t("debrief.staticRubric")}
            </button>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-pass/35 bg-pass/10 px-2.5 py-0.5 font-mono text-xs text-pass">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {t("debrief.completed")}
          </span>
        )}
      </div>

      {(reviewReady || mode === "learning") && <>
      {isCompleted && showCompletionCard && <CompletionCard
          completionSummary={completionSummary}
          sessionId={sessionId}
          weaknessTransitions={debrief?.weaknessTransitions}
          weaknesses={weaknesses}
          fallbackRoute={fallbackRoute}
          fallbackLabel={fallbackLabel}
        />}

      {!learning && !isCompleted && activePrefillCount > 0 ? (
        <div className="rounded-lg border border-accent/35 bg-accent/10 px-3 py-2 text-xs text-accent-hover">
          {activePrefillCount} criterion verdict{activePrefillCount === 1 ? "" : "s"} pre-filled
          from deterministic test evidence (labeled <span className="font-mono">SUGGESTED</span>,
          editable). Quick-check, press <span className="kbd">1</span>–<span className="kbd">4</span>{" "}
          and <span className="kbd">Enter</span> to finish.
        </div>
      ) : null}

      {warnings.length > 0 ? (
        <div className="rounded-lg border border-warn/35 bg-warn/10 px-3 py-2 text-xs text-warn space-y-1">
          {warnings.map((w, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      ) : null}

      {!learning && requiredUnassessed.length > 0 && !isCompleted ? (
        <div className="flex items-start gap-2 rounded-lg border border-warn/30 bg-warn/5 px-3 py-2 text-xs text-fg-secondary">
          <AlertTriangle className="h-3.5 w-3.5 mt-0.5 text-warn shrink-0" />
          <span>
            {t("debrief.incompleteLead")}{" "}
            <span className="font-medium text-warn">
              {requiredUnassessed.map((c) => c.title).join(", ")}
            </span>{" "}
            {t("debrief.incompleteTail")}
          </span>
        </div>
      ) : null}

      {debrief ? (
        <DebriefFeedbackGrid
          debrief={debrief}
          learning={learning}
          expressionAnalysis={expressionAnalysis}
        />
      ) : null}

      <DebriefChecklist
        learning={learning}
        rubric={rubric}
        effectiveAssessments={effectiveAssessments}
        manualDrafts={manualDrafts}
        prefills={prefills}
        editedIds={editedIds}
        evidenceMap={evidenceMap}
        showManualOverrides={reviewReady && showManualOverrides}
        isCompleted={isCompleted || !reviewReady}
        onToggleManualOverrides={() => setShowManualOverrides((v) => !v)}
        onClearSuggestions={() => setPrefillsCleared(true)}
        onEditCriterion={(id, next) => setEdits(prev => ({ ...prev, [id]: next }))}
        onJumpToEvidence={onJumpToEvidence}
      />

      <WeaknessFollowUpSection
        visible={showCompletionCard}
        mode={mode}
        isCompleted={isCompleted}
        debrief={debrief}
        weaknesses={weaknesses}
        drillMatches={drillMatches}
        knownSkillIds={knownSkillIds}
        enrollableItems={enrollableItems}
        dismissedSkillIds={dismissedSkillIds}
        unknownSkillIds={unknownSkillIds}
        selectedSkillIds={selectedEnrollSkills}
        onToggleSkill={toggleEnrollSkill}
        onWeaknessUpdated={onWeaknessUpdated}
      />

      {cardId ? (
        <PersonalTakeawayInput
          cardId={cardId} sessionId={sessionId}
          skillIds={[...new Set([...skillIds, ...rubric.map((r) => r.skill_id)])]}
          preferredSkillId={enrollableItems[0]?.skillId ?? skillIds[0] ?? null}
          takeaways={takeaways} onChanged={onTakeawaysChanged}
        />
      ) : null}

      {!isCompleted && selectedEnrollSkills.size > 0 && mode === "practice" ? (
        <div className="rounded-md border border-accent/35 bg-accent/10 px-3 py-1.5 text-xs text-accent-hover">
          {selectedEnrollSkills.size} weak sub-point
          {selectedEnrollSkills.size === 1 ? "" : "s"} will be queued as targeted
          review item{selectedEnrollSkills.size === 1 ? "" : "s"} — rate the whole card
          freely without forcing <span className="font-mono">Again</span>.
        </div>
      ) : null}

      {solutionExposed && mode === "practice" && !isCompleted && <p className="text-xs text-warn">
        {locale === "zh" ? "已查看答案。建议选择 Again 或跳过评分，稍后独立再试。" : "Solution viewed. Choose Again or skip grading and try independently later."}
      </p>}
      {!finishFirst && ratingPanel}

      {showRedo && onRedo ? (
        <DebriefRedoBanner redoing={redoing} onRedo={onRedo} />
      ) : null}
      </>}
    </div>
  );
}
