"use client";

import React from "react";
import { Loader2, RotateCcw } from "lucide-react";
import type { DebriefSummary, RunnerResult } from "@/core/contracts";
import type { ExpressionAnalysis } from "@/core/assessment";
import { useLocale } from "@/components/lib/i18n";

export function DebriefFeedbackGrid({
  debrief,
  learning,
  testVerdict,
  expressionAnalysis = null,
}: {
  debrief: DebriefSummary;
  learning: boolean;
  testVerdict?: RunnerResult["verdict"];
  expressionAnalysis?: ExpressionAnalysis | null;
}) {
  const { t } = useLocale();
  // Static coverage describes the evaluation snapshot. The checklist shows live grades.
  const feedback = ([
    ["correctness", t("debrief.correctness"), debrief.interviewFeedback.correctness],
    ["independence", t("debrief.independence"), debrief.interviewFeedback.independence],
    ["reasoning", t("debrief.reasoning"), debrief.interviewFeedback.reasoning],
    ["expression", t("debrief.expression"), debrief.interviewFeedback.expression],
  ] as const).filter(([key, , text]) => {
    if (!text?.trim()) return false;
    if (debrief.evaluatorType === "llm") return true;
    if (key === "correctness") {
      // Retain a saved result when the underlying run is no longer available.
      return text !== "No automated test run recorded; verify manually against the rubric." &&
        (!testVerdict || text !== `Latest runner verdict: ${testVerdict}.`);
    }
    if (key === "independence") return learning || text !== "No hints or solution reveals recorded.";
    if (key === "expression") return text !== "Manual/static debrief — review clarity against rubric points.";
    return text !== "All required rubric criteria have been reviewed." &&
      text !== `Required criteria awaiting review: ${debrief.requiredUnassessedIds?.join(", ")}.` &&
      !/^Static rubric debrief ready; \d+ required criterion\(s\) remain unassessed\.$/.test(text);
  });
  if (!feedback.length) return null;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-2.5">
      {feedback.map(([key, label, text]) => (
        <div
          key={key}
          className="rounded-lg border border-border-subtle bg-canvas/70 px-3 py-2"
        >
          <div className="font-mono text-xs uppercase tracking-wider text-fg-muted mb-0.5">
            {label}
          </div>
          {key === "expression" && expressionAnalysis && expressionAnalysis.evaluatedTurns > 0 ? (
            <div className="mb-1.5 flex flex-wrap items-center gap-1">
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-xs ${
                  expressionAnalysis.conclusionFirst
                    ? "border-pass/35 bg-pass/10 text-pass"
                    : "border-warn/35 bg-warn/10 text-warn"
                }`}
              >
                {expressionAnalysis.conclusionFirst ? "Conclusion-first" : "Lead w/ conclusion"}
              </span>
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-xs ${
                  expressionAnalysis.hasClearHierarchy
                    ? "border-accent-cyan/35 bg-accent-cyan/10 text-accent-cyan"
                    : "border-warn/35 bg-warn/10 text-warn"
                }`}
              >
                {expressionAnalysis.hasClearHierarchy ? "Clear hierarchy" : "Add structure"}
              </span>
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-xs ${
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
  );
}

export function DebriefRedoBanner({
  redoing,
  onRedo,
}: {
  redoing: boolean;
  onRedo: () => void;
}) {
  const { locale } = useLocale();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warn/35 bg-warn/10 px-4 py-3">
      <div className="space-y-0.5 min-w-0">
        <div className="text-xs font-semibold text-fg-primary">
          Strike while it&apos;s fresh — lock in the fix
        </div>
        <p className="text-xs text-fg-secondary">
          {locale === "zh"
            ? "遮住答案 · 趁热重来：开启关联的练习重试会话，再次隐藏参考答案。"
            : "Opens a linked Practice retry with reference answers hidden again."}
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
  );
}
