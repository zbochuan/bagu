"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import type { AssistantStatus } from "@/core/assistant-status";
import { usePrivacyPolicy } from "@/components/layout/AppShell";
import type {
  AssessmentRecord,
  AssessmentVerdict,
  DebriefSummary,
  ExaminerMessageRecord,
  FsrsRating,
  ObservationRecord,
  RubricCriterion,
  SessionMode,
} from "@/core/contracts";
import type { ExpressionAnalysis } from "@/core/assessment";
import { AssessmentVerdictBadge } from "@/components/ui/Badges";
import { useLocale } from "@/components/lib/i18n";

import {
  buildEvidenceMap,
  formatSkillLabel,
  resolveEvidenceTarget,
  type EvidenceTarget,
} from "./evidence-labels";
import { EvidencePill } from "./EvidencePill";
import { RatingPanel, RATING_OPTIONS } from "./RatingPanel";

export interface ManualAssessmentDraft {
  criterionId: string;
  verdict: AssessmentVerdict;
  rationale: string;
  evidenceIds: string[];
}

export interface DebriefPanelProps {
  mode: SessionMode;
  rubric: RubricCriterion[];
  debrief: DebriefSummary | null;
  assessments: AssessmentRecord[];
  observations?: ObservationRecord[];
  messages?: ExaminerMessageRecord[];
  fsrsPreview: Record<FsrsRating, { scheduledDays: number; elapsedDays: number }> | null;
  suggestedRating: FsrsRating | null;
  isCompleted: boolean;
  userFinalRating: FsrsRating | null;
  evaluating: boolean;
  completing: boolean;
  assistantStatus?: AssistantStatus;
  onEvaluate: (preferManual: boolean) => void;
  onComplete: (rating: FsrsRating | null, manualAssessments?: ManualAssessmentDraft[]) => void;
  expressionAnalysis?: ExpressionAnalysis | null;
  showRedo?: boolean;
  redoing?: boolean;
  onRedo?: () => void;
  onJumpToEvidence?: (target: EvidenceTarget) => void;
}

export function DebriefPanel({
  mode,
  rubric,
  debrief,
  assessments,
  observations = [],
  messages = [],
  fsrsPreview,
  suggestedRating,
  isCompleted,
  userFinalRating,
  evaluating,
  completing,
  assistantStatus: assistantStatusProp,
  onEvaluate,
  onComplete,
  expressionAnalysis = null,
  showRedo = false,
  redoing = false,
  onRedo,
  onJumpToEvidence,
}: DebriefPanelProps) {
  const { assistantStatus: contextAssistantStatus } = usePrivacyPolicy();
  const assistantStatus = assistantStatusProp ?? contextAssistantStatus;
  const aiOnline = assistantStatus.mode === "online";
  const { locale, t } = useLocale();
  const [selectedRating, setSelectedRating] = useState<FsrsRating | null>(
    userFinalRating ?? suggestedRating,
  );
  // Only user edits override the evaluator. Collapsing the editor keeps edits.
  const [edits, setEdits] = useState<Record<string, ManualAssessmentDraft>>({});
  const [showManualOverrides, setShowManualOverrides] = useState(debrief?.evaluatorType !== "llm");
  const effectiveAssessments = isCompleted ? assessments : debrief?.assessments ?? assessments;
  const evidenceMap = useMemo(
    () => buildEvidenceMap(observations, messages, locale),
    [observations, messages, locale],
  );
  const manualDrafts = new Map(rubric.map(({ id }) => {
    const found = effectiveAssessments.find(a => a.criterionId === id);
    const original: ManualAssessmentDraft = {
      criterionId: id,
      verdict: found?.verdict ?? "unassessed",
      rationale: found?.evaluatorType === "static" ? "" : found?.rationale ?? "",
      evidenceIds: found?.evidenceIds ?? [],
    };
    return [id, isCompleted ? original : edits[id] ?? original];
  }));

  useEffect(() => {
    if (userFinalRating) {
      setSelectedRating(userFinalRating);
    } else if (suggestedRating && !selectedRating) {
      setSelectedRating(suggestedRating);
    }
  }, [suggestedRating, userFinalRating, selectedRating]);

  useEffect(() => {
    setEdits({});
    setShowManualOverrides(debrief?.evaluatorType !== "llm");
  }, [debrief]);

  // Keyboard shortcuts 1/2/3/4 for FSRS rating selection in Practice mode
  useEffect(() => {
    if (isCompleted || mode !== "practice") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        !target ||
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable ||
        target.closest(".cm-editor")
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const matched = RATING_OPTIONS.find((opt) => opt.key === e.key);
      if (matched) {
        e.preventDefault();
        setSelectedRating(matched.rating);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCompleted, mode]);

  const requiredUnassessed = rubric.filter((crit) => {
    if (!crit.required) return false;
    const verdict = manualDrafts.get(crit.id)?.verdict;
    return !verdict || verdict === "unassessed";
  });

  const handleConfirm = (skipRating = false) => {
    const ratingToSave = mode === "learning" || skipRating ? null : selectedRating;
    const manualList = Object.keys(edits).length
      ? Array.from(manualDrafts.values())
      : undefined;
    onComplete(ratingToSave, manualList);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-elevated/50 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-accent-hover" />
          <div>
            <div className="text-xs font-semibold text-fg-primary">
              {t("debrief.title")}
            </div>
            <div className="text-[11px] text-fg-muted">
              {debrief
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
                className="text-[11px] font-medium text-accent-cyan hover:underline whitespace-nowrap"
              >
                Configure model →
              </Link>
            ) : null}
            <button
              type="button"
              disabled={evaluating}
              onClick={() => {
                setShowManualOverrides(true);
                onEvaluate(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-elevated px-2.5 py-1.5 text-xs font-medium text-fg-primary hover:bg-hover disabled:opacity-50 transition-colors"
            >
              {t("debrief.staticRubric")}
            </button>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-pass/35 bg-pass/10 px-2.5 py-0.5 font-mono text-[11px] text-pass">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {t("debrief.completed")}
          </span>
        )}
      </div>

      {debrief && debrief.warnings.length > 0 ? (
        <div className="rounded-lg border border-warn/35 bg-warn/10 px-3 py-2 text-xs text-warn space-y-1">
          {debrief.warnings.map((w, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      ) : null}

      {requiredUnassessed.length > 0 && !isCompleted ? (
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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {(
            [
              ["correctness", t("debrief.correctness"), debrief.interviewFeedback.correctness],
              ["independence", t("debrief.independence"), debrief.interviewFeedback.independence],
              ["reasoning", t("debrief.reasoning"), debrief.interviewFeedback.reasoning],
              ["expression", t("debrief.expression"), debrief.interviewFeedback.expression],
            ] as const
          ).map(([key, label, text]) => (
            <div
              key={key}
              className="rounded-lg border border-border-subtle bg-canvas/70 px-3 py-2"
            >
              <div className="font-mono text-[10px] uppercase tracking-wider text-fg-muted mb-0.5">
                {label}
              </div>
              {key === "expression" && expressionAnalysis && expressionAnalysis.evaluatedTurns > 0 ? (
                <div className="mb-1.5 flex flex-wrap items-center gap-1">
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[9px] ${
                      expressionAnalysis.conclusionFirst
                        ? "border-pass/35 bg-pass/10 text-pass"
                        : "border-warn/35 bg-warn/10 text-warn"
                    }`}
                  >
                    {expressionAnalysis.conclusionFirst ? "Conclusion-first" : "Lead w/ conclusion"}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[9px] ${
                      expressionAnalysis.hasClearHierarchy
                        ? "border-accent-cyan/35 bg-accent-cyan/10 text-accent-cyan"
                        : "border-warn/35 bg-warn/10 text-warn"
                    }`}
                  >
                    {expressionAnalysis.hasClearHierarchy ? "Clear hierarchy" : "Add structure"}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[9px] ${
                      expressionAnalysis.concisenessStatus === "balanced"
                        ? "border-pass/35 bg-pass/10 text-pass"
                        : expressionAnalysis.concisenessStatus === "rambling"
                          ? "border-fail/35 bg-fail/10 text-fail"
                          : "border-border-subtle bg-elevated text-fg-muted"
                    }`}
                  >
                    {expressionAnalysis.concisenessStatus === "balanced"
                      ? "~90s pacing"
                      : expressionAnalysis.concisenessStatus}
                  </span>
                </div>
              ) : null}
              <div className="text-xs text-fg-secondary leading-relaxed whitespace-pre-line">{text}</div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="font-mono text-[11px] uppercase tracking-wider text-fg-muted">
            {t("debrief.checklistHeader")} ({rubric.length})
          </h4>
          {!isCompleted ? (
            <button
              type="button"
              onClick={() => setShowManualOverrides((v) => !v)}
              className="text-[11px] text-accent-hover hover:underline"
            >
              {showManualOverrides ? t("debrief.hideManual") : t("debrief.editManual")}
            </button>
          ) : null}
        </div>

        <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-canvas/60">
          {rubric.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-fg-muted">
              No rubric criteria attached to this snapshot.
            </div>
          ) : (
            rubric.map((crit) => {
              const found = effectiveAssessments.find((a) => a.criterionId === crit.id);
              const draft = manualDrafts.get(crit.id)!;

              return (
                <div key={crit.id} className="p-3 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-medium text-fg-primary">
                          {crit.title}
                        </span>
                        <span className="rounded bg-elevated px-1 py-0.2 font-mono text-[9px] text-fg-muted border border-border-subtle">
                          {crit.required ? "REQ" : "OPT"}
                        </span>
                        <span className="text-[10px] text-accent-cyan">
                          {formatSkillLabel(crit.skill_id)}
                        </span>
                      </div>
                      {crit.criteria.length > 0 ? (
                        <ul className="mt-1 space-y-0.5 text-[11px] text-fg-muted">
                          {crit.criteria.map((item, idx) => (
                            <li key={idx}>• {item}</li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                    <AssessmentVerdictBadge verdict={draft.verdict} />
                  </div>

                  {draft.rationale && (isCompleted || !showManualOverrides) ? (
                    <p className="text-xs text-fg-secondary leading-relaxed">
                      {draft.rationale}
                    </p>
                  ) : null}

                  {found?.evidenceIds && found.evidenceIds.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] text-fg-muted">{t("debrief.sources")}</span>
                      {found.evidenceIds.map((eid) => (
                        <EvidencePill
                          key={eid}
                          target={resolveEvidenceTarget(eid, evidenceMap, locale)}
                          onJump={onJumpToEvidence}
                        />
                      ))}
                    </div>
                  ) : null}

                  {found?.evidenceInvalidated ? (
                    <p className="text-[10px] text-warn">
                      ⚠ {t("debrief.evidenceCleared")}
                    </p>
                  ) : null}

                  {showManualOverrides && !isCompleted ? (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <div className="flex items-center gap-1 shrink-0">
                        {(["pass", "partial", "fail", "unassessed"] as const).map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() =>
                              setEdits((prev) => ({
                                ...prev,
                                [crit.id]: { ...draft, verdict: v },
                              }))
                            }
                            className={`rounded border px-2 py-1 font-mono text-[10px] uppercase transition-colors ${
                              draft.verdict === v
                                ? "border-accent bg-accent/20 text-accent-hover"
                                : "border-border-subtle bg-elevated text-fg-muted hover:text-fg-primary"
                            }`}
                          >
                            {v === "unassessed" ? "n/a" : v}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={draft.rationale}
                        onChange={(e) =>
                          setEdits((prev) => ({
                            ...prev,
                            [crit.id]: { ...draft, rationale: e.target.value },
                          }))
                        }
                        placeholder={t("debrief.notePlaceholder")}
                        className="flex-1 rounded border border-border-subtle bg-surface px-2.5 py-1 text-xs text-fg-primary placeholder:text-fg-muted focus:border-accent focus:outline-none"
                      />
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </div>

      {debrief && debrief.proposedWeaknesses.length > 0 ? (
        <div className="rounded-lg border border-warn/25 bg-warn/5 p-3 space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-warn">
            {t("debrief.proposedTasks")}
          </div>
          {debrief.proposedWeaknesses.map((pw) => (
            <div
              key={pw.taskKey}
              className="rounded border border-border-subtle bg-canvas/70 px-2.5 py-1.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-fg-primary">{pw.title}</span>
                <span className="text-[10px] text-accent-cyan">{formatSkillLabel(pw.skillId)}</span>
              </div>
              <p className="text-[11px] text-fg-muted mt-0.5">{pw.prompt}</p>
            </div>
          ))}
        </div>
      ) : null}

      <RatingPanel
        mode={mode}
        isCompleted={isCompleted}
        completing={completing}
        suggestedRating={suggestedRating}
        userFinalRating={userFinalRating}
        debrief={debrief}
        fsrsPreview={fsrsPreview}
        selectedRating={selectedRating}
        setSelectedRating={setSelectedRating}
        handleConfirm={handleConfirm}
      />

      {showRedo && onRedo ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warn/35 bg-warn/10 px-4 py-3">
          <div className="space-y-0.5 min-w-0">
            <div className="text-xs font-semibold text-fg-primary">
              Strike while it&apos;s fresh — lock in the fix
            </div>
            <p className="text-[11px] text-fg-secondary">
              Opens a linked Practice retry with reference answers hidden again (遮住答案 · 趁热重来).
            </p>
          </div>
          <button
            type="button"
            disabled={redoing}
            onClick={onRedo}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-md bg-warn px-3.5 py-1.5 text-xs font-semibold text-canvas hover:bg-warn/90 disabled:opacity-50 transition-colors"
          >
            {redoing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            Hide Answer · Redo Now
          </button>
        </div>
      ) : null}
    </div>
  );
}
