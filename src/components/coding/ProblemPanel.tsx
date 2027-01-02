"use client";

import {
  ClipboardCheck,
  Eye,
  FileText,
  Flag,
  FlaskConical,
} from "lucide-react";
import { hot100 } from "@/core/hot100";
import type { RunnerResult } from "@/core/contracts";
import { useLocale } from "@/components/lib/i18n";
import { type SessionDetailData } from "@/components/lib/ui-types";
import { MarkdownView } from "@/components/ui/MarkdownView";
import { CourseContinuation } from "./CourseContinuation";
import { formatSkillLabel } from "./evidence-labels";
import { ScratchpadPanel, type ScratchpadPanelProps } from "./ScratchpadPanel";
import { TestRunPanel } from "./TestCaseViews";

export type ProblemTab = "problem" | "tests" | "rubric" | "solution";

export function ProblemPanel({
  visible,
  data,
  code,
  scratchpad,
  onScratchpadChange,
  onScratchpadReset,
  leftTab,
  setLeftTab,
  onRequestGiveUp,
  inspectedRun,
  onClearInspectedRun,
  highlightRun,
}: {
  visible: boolean;
  data: SessionDetailData;
  code: string;
  scratchpad: ScratchpadPanelProps["state"];
  onScratchpadChange: ScratchpadPanelProps["onChange"];
  onScratchpadReset: () => void;
  leftTab: ProblemTab;
  setLeftTab: (tab: ProblemTab) => void;
  onRequestGiveUp: () => void;
  inspectedRun?: { runNumber: number; result: RunnerResult } | null;
  onClearInspectedRun?: () => void;
  highlightRun?: boolean;
}) {
  const { t, locale } = useLocale();
  const { session, snapshot, latestRun } = data;
  const problem = hot100.get(session.cardId);
  const isCompleted = session.stage === "COMPLETED";
  const isPaused = session.stage === "PAUSED";
  const isLearning = session.mode === "learning";

  return (
    <section className="problem-pane flex w-[32%] min-w-[260px] max-w-[460px] flex-col border-r border-border-subtle bg-surface min-h-0">
      <div className="flex shrink-0 items-center border-b border-border-subtle bg-canvas/50 px-1">
        {(
          [
            { id: "problem", label: t("arena.problem"), icon: FileText },
            { id: "tests", label: t("arena.tests"), icon: FlaskConical },
            { id: "rubric", label: t("arena.rubric"), icon: ClipboardCheck },
            ...(session.solutionExposed || isLearning
              ? [{ id: "solution" as const, label: t("arena.solution"), icon: Eye }]
              : []),
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            disabled={isPaused && id === "solution" && !session.solutionExposed}
            onClick={() => setLeftTab(id)}
            className={`flex items-center gap-1 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              leftTab === id
                ? "border-accent text-fg-primary"
                : "border-transparent text-fg-muted hover:text-fg-secondary"
            }`}
          >
            <Icon className="h-3 w-3" />
            {label}
          </button>
        ))}
      </div>

      {visible && isCompleted && <CourseContinuation session={session} />}

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {leftTab === "problem" ? (
          <div className="space-y-4">
            {problem && (
              <a
                className="text-xs text-accent-cyan hover:underline"
                target="_blank"
                rel="noreferrer"
                href={`https://leetcode.cn/problems/${problem.slug}/`}
              >
                LeetCode #{problem.number}{locale === "zh" ? ` · ${problem.title}` : ""} ↗
              </a>
            )}
            <MarkdownView content={snapshot.payload.prompt_markdown} />
            {snapshot.payload.entrypoint ? (
              <div className="rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-mono text-xs text-fg-secondary">
                entrypoint:{" "}
                <span className="text-accent-cyan">
                  {snapshot.payload.entrypoint}
                </span>
              </div>
            ) : null}
            {(session.stage === "CODING" || session.stage === "FOLLOW_UP") && !session.solutionExposed ? (
              <div className="pt-2 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={isLearning ? () => setLeftTab("solution") : onRequestGiveUp}
                  className="inline-flex items-center gap-1.5 rounded border border-border-subtle bg-elevated px-2.5 py-1 text-xs text-fg-muted hover:border-warn/40 hover:text-warn transition-colors"
                >
                  <Flag className="h-3 w-3" />
                  {isLearning ? t("arena.revealSolution") : t("arena.giveUpReveal")}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {leftTab === "tests" ? (
          <div className="space-y-3">
            <TestRunPanel
              fixtures={snapshot.payload.fixtures}
              latestRun={latestRun}
              inspectedRun={inspectedRun}
              onClearInspectedRun={onClearInspectedRun}
              highlightRun={highlightRun}
            />
            {snapshot.payload.entrypoint ? (
              <ScratchpadPanel
                sessionId={session.id}
                code={code}
                state={scratchpad}
                onChange={onScratchpadChange}
                onReset={onScratchpadReset}
                disabled={isCompleted || isPaused}
              />
            ) : null}
          </div>
        ) : null}

        {leftTab === "rubric" && snapshot.payload.rubric.length === 0 && !isLearning ? (
          <p className="text-sm leading-relaxed text-fg-secondary">
            {locale === "zh"
              ? "先独立完成练习。进入复盘后可以查看详细评分项。"
              : "Try the problem on your own. Detailed criteria appear in the debrief."}
          </p>
        ) : leftTab === "rubric" ? (
          <div className="space-y-2.5">
            <p className="font-mono text-xs uppercase tracking-wider text-fg-muted">
              {t("arena.checklistTitle")}
            </p>
            {snapshot.payload.rubric.map((crit) => (
              <div
                key={crit.id}
                className="rounded-lg border border-border-subtle bg-canvas p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-fg-primary">
                    {crit.title}
                  </span>
                  <span className="font-mono text-xs text-accent-cyan">
                    {crit.required ? "REQ" : "OPT"}
                  </span>
                </div>
                <div className="text-xs text-fg-muted">
                  {formatSkillLabel(crit.skill_id)}
                </div>
                {crit.criteria.map((c, idx) => (
                  <p key={idx} className="text-xs text-fg-secondary">
                    • {c}
                  </p>
                ))}
              </div>
            ))}
          </div>
        ) : null}

        {leftTab === "solution" && (session.solutionExposed || isLearning) ? (
          <div className="space-y-2">
            <div className="font-mono text-xs uppercase tracking-wider text-warn">
              Reference Solution ({session.solutionExposed ? "revealed" : "learning mode"})
            </div>
            <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-[#0d0d10] p-3 font-mono text-xs text-fg-primary leading-relaxed">
              <code>
                {snapshot.payload.solution_code || "No reference solution provided."}
              </code>
            </pre>
          </div>
        ) : null}
      </div>
    </section>
  );
}
