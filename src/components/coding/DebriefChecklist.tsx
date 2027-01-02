"use client";
// @see doc/subsystems/web-arenas.md

import React from "react";
import type {
  AssessmentRecord,
  AssessmentVerdict,
  RubricCriterion,
} from "@/core/contracts";
import type { DeterministicPrefill } from "@/core/assessment";
import { useLocale } from "@/components/lib/i18n";
import { AssessmentVerdictBadge } from "@/components/ui/Badges";
import type { ManualAssessmentDraft } from "./DebriefPanel";
import {
  buildEvidenceMap,
  formatSkillLabel,
  resolveEvidenceTarget,
  type EvidenceTarget,
} from "./evidence-labels";
import { EvidencePill } from "./EvidencePill";

export interface DebriefChecklistProps {
  learning: boolean;
  rubric: RubricCriterion[];
  effectiveAssessments: AssessmentRecord[];
  manualDrafts: Map<string, ManualAssessmentDraft>;
  prefills: Record<string, DeterministicPrefill>;
  editedIds: ReadonlySet<string>;
  evidenceMap: ReturnType<typeof buildEvidenceMap>;
  showManualOverrides: boolean;
  isCompleted: boolean;
  onToggleManualOverrides: () => void;
  onClearSuggestions: () => void;
  onEditCriterion: (criterionId: string, next: ManualAssessmentDraft) => void;
  onJumpToEvidence?: (target: EvidenceTarget) => void;
}

export function DebriefChecklist({
  learning,
  rubric,
  effectiveAssessments,
  manualDrafts,
  prefills,
  editedIds,
  evidenceMap,
  showManualOverrides,
  isCompleted,
  onToggleManualOverrides,
  onClearSuggestions,
  onEditCriterion,
  onJumpToEvidence,
}: DebriefChecklistProps) {
  const { locale, t } = useLocale();
  const zh = locale === "zh";
  const required = rubric.filter(c => c.required);
  const graded = required.filter(c => manualDrafts.get(c.id)!.verdict !== "unassessed").length;
  const activeSuggestionCount = rubric.filter(
    (c) => !isCompleted && Boolean(prefills[c.id]) && !editedIds.has(c.id),
  ).length;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!learning && required.length > 0 ? (
          <div role="status" className="text-xs font-medium text-fg-primary">
            {zh ? "必评项" : "Required grades"}{" "}
            <span className={graded < required.length ? "text-warn" : undefined}>{graded}/{required.length}</span>
            {activeSuggestionCount > 0 && <span className="text-accent-hover">
              {zh ? ` · 建议 ${activeSuggestionCount} 项` : ` · ${activeSuggestionCount} suggested`}
            </span>}
          </div>
        ) : (
          <h4 className="font-mono text-xs uppercase tracking-wider text-fg-muted">
            {t("debrief.checklistHeader")} ({rubric.length})
          </h4>
        )}
        {!isCompleted ? (
          <div className="flex items-center gap-3">
            {activeSuggestionCount > 0 ? (
              <button
                type="button"
                onClick={onClearSuggestions}
                className="text-xs text-fg-muted hover:text-fg-primary hover:underline"
              >
                {zh ? `清除 ${activeSuggestionCount} 项建议` : `Clear ${activeSuggestionCount} suggested`}
              </button>
            ) : null}
            <button
              type="button"
              onClick={onToggleManualOverrides}
              className="text-xs text-accent-hover hover:underline"
            >
              {showManualOverrides ? t("debrief.hideManual") : t("debrief.editManual")}
            </button>
          </div>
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
            const suggestion = prefills[crit.id];
            const isSuggested = !isCompleted && Boolean(suggestion) && !editedIds.has(crit.id);
            const pendingGrade = !editedIds.has(crit.id) && found?.evaluatorType !== "llm" && draft.verdict === "unassessed" &&
              draft.rationale === "Pending manual verification against static rubric.";
            const criteria = crit.criteria.length > 0 && (
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-fg-secondary">
                {crit.criteria.map((item, idx) => <li key={idx}>{item}</li>)}
              </ul>
            );

            return (
              <div
                key={crit.id}
                className={`@container p-3 space-y-2 ${isSuggested ? "bg-accent/5" : ""}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-fg-primary">
                        {crit.title}
                      </span>
                      {!learning && <span className="rounded bg-elevated px-1 py-0.2 font-mono text-xs text-fg-muted border border-border-subtle">
                        {crit.required ? "REQ" : "OPT"}
                      </span>}
                      {(learning || !crit.criteria.length) && <span className="text-xs text-accent-cyan">
                        {formatSkillLabel(crit.skill_id)}
                      </span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(!learning || draft.verdict !== "unassessed") && <AssessmentVerdictBadge verdict={draft.verdict} />}
                    {isSuggested ? (
                      <span
                        className="rounded border border-accent/35 bg-accent/10 px-1.5 py-0.2 font-mono text-xs uppercase tracking-wider text-accent-hover"
                        title={suggestion?.rationale}
                      >
                        {zh ? "建议" : "Suggested"}
                      </span>
                    ) : null}
                  </div>
                </div>

                {learning ? criteria : criteria && (
                  <details className="text-xs">
                    <summary className="cursor-pointer text-accent-cyan">
                      {zh ? "评判标准" : "Criteria"} · {formatSkillLabel(crit.skill_id)}
                    </summary>
                    {criteria}
                  </details>
                )}

                {draft.rationale && !pendingGrade && (isCompleted || !showManualOverrides) ? (
                  <p className="text-xs text-fg-secondary leading-relaxed">
                    {draft.rationale}
                  </p>
                ) : null}

                {draft.evidenceIds.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-fg-muted">{t("debrief.sources")}</span>
                    {draft.evidenceIds.map((eid) => (
                      <EvidencePill
                        key={eid}
                        target={resolveEvidenceTarget(eid, evidenceMap, locale)}
                        onJump={onJumpToEvidence}
                      />
                    ))}
                  </div>
                ) : null}

                {found?.evidenceInvalidated ? (
                  <p className="text-xs text-warn">
                    ⚠ {t("debrief.evidenceCleared")}
                  </p>
                ) : null}

                {showManualOverrides && !isCompleted ? (
                  <div className="flex flex-col @lg:flex-row gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1 shrink-0">
                      {(["pass", "partial", "fail", "unassessed"] as AssessmentVerdict[]).map(
                        (v) => (
                          <button
                            key={v}
                            type="button"
                            aria-pressed={draft.verdict === v}
                            onClick={() =>
                              onEditCriterion(crit.id, { ...draft, verdict: v })
                            }
                            className={`rounded border px-2 py-1 font-mono text-xs uppercase transition-colors ${
                              draft.verdict === v
                                ? "border-accent bg-accent/20 text-accent-hover"
                                : "border-border-subtle bg-elevated text-fg-muted hover:text-fg-primary"
                            }`}
                          >
                            {v === "unassessed" ? "n/a" : v}
                          </button>
                        ),
                      )}
                    </div>
                    <input
                      type="text"
                      value={draft.rationale}
                      onChange={(e) =>
                        onEditCriterion(crit.id, { ...draft, rationale: e.target.value })
                      }
                      placeholder={t("debrief.notePlaceholder")}
                      aria-label={t("debrief.notePlaceholder")}
                      className="min-w-0 @lg:flex-1 rounded border border-border-subtle bg-surface px-2.5 py-1 text-xs text-fg-primary placeholder:text-fg-muted focus:border-accent-focus focus:outline-none"
                    />
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
