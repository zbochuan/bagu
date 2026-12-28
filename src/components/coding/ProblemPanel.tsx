"use client";

import {
  CheckCircle2,
  Eye,
  Terminal,
  XCircle,
  ClipboardCheck,
  FileText,
  FlaskConical,
  Flag,
} from "lucide-react";
import { hot100 } from "@/core/hot100";
import { type SessionDetailData } from "@/components/lib/ui-types";
import { RunVerdictBadge } from "@/components/ui/Badges";
import { MarkdownView } from "@/components/ui/MarkdownView";

export type ProblemTab = "problem" | "tests" | "rubric" | "solution";

export function ProblemPanel({ data, leftTab, setLeftTab, onReveal }: {
  data: SessionDetailData;
  leftTab: ProblemTab;
  setLeftTab: (tab: ProblemTab) => void;
  onReveal: () => void;
}) {
  const { session, snapshot, latestRun } = data;
  const problem = hot100.get(session.cardId);
  const isCompleted = session.stage === "COMPLETED";
  const isLearning = session.mode === "learning";
  return (
    <section className="flex w-[32%] min-w-[260px] max-w-[460px] flex-col border-r border-border-subtle bg-surface min-h-0">
      <div className="flex shrink-0 items-center border-b border-border-subtle bg-canvas/50 px-1">
        {(
          [
            { id: "problem", label: "Problem", icon: FileText },
            { id: "tests", label: "Tests", icon: FlaskConical },
            { id: "rubric", label: "Rubric", icon: ClipboardCheck },
            ...(session.solutionExposed || isLearning
              ? [{ id: "solution" as const, label: "Solution", icon: Eye }]
              : []),
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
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

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {leftTab === "problem" ? (
          <div className="space-y-4">
            {problem && (
              <a className="text-xs text-accent-cyan hover:underline" target="_blank" rel="noreferrer"
                href={`https://leetcode.cn/problems/${problem.slug}/`}>
                LeetCode #{problem.number} · {problem.title} ↗
              </a>
            )}
            <MarkdownView content={snapshot.payload.prompt_markdown} />
            {snapshot.payload.entrypoint ? (
              <div className="rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-mono text-[11px] text-fg-secondary">
                entrypoint:{" "}
                <span className="text-accent-cyan">{snapshot.payload.entrypoint}</span>
              </div>
            ) : null}
            {!isCompleted && session.stage !== "PAUSED" && !session.solutionExposed ? (
              <div className="pt-2 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() =>
                    onReveal()
                  }
                  className="inline-flex items-center gap-1.5 rounded border border-border-subtle bg-elevated px-2.5 py-1 text-xs text-fg-muted hover:border-warn/40 hover:text-warn transition-colors"
                >
                  <Flag className="h-3 w-3" />
                  {isLearning ? "Reveal Solution" : "Give Up / Reveal Solution"}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {leftTab === "tests" ? (
          <div className="space-y-3">
            {!latestRun ? (
              <div className="rounded-lg border border-border-subtle bg-canvas p-5 text-center space-y-2">
                <Terminal className="h-6 w-6 mx-auto text-fg-muted" />
                <p className="text-xs text-fg-secondary">
                  No run yet. Click <span className="font-semibold text-pass">Run Code</span>{" "}
                  or press <span className="kbd">⌘↵</span> to execute against{" "}
                  {snapshot.payload.fixtures.length} fixture(s).
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-canvas px-3 py-2">
                  <div className="flex items-center gap-2">
                    <RunVerdictBadge verdict={latestRun.verdict} />
                    <span className="font-mono text-[11px] text-fg-secondary">
                      {latestRun.cases.filter((c) => c.passed).length}/
                      {latestRun.cases.length} passed
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-fg-muted">
                    exec {Math.round(latestRun.execution_ms)}ms
                  </span>
                </div>

                {latestRun.error ? (
                  <pre className="overflow-x-auto rounded-lg border border-fail/35 bg-fail/10 p-3 font-mono text-[11px] text-fail whitespace-pre-wrap">
                    {latestRun.error}
                  </pre>
                ) : null}

                <div className="space-y-2">
                  {latestRun.cases.map((tc) => (
                    <div
                      key={tc.id}
                      className="rounded-lg border border-border-subtle bg-canvas/70 p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {tc.passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-pass shrink-0" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-fail shrink-0" />
                          )}
                          <span className="truncate text-xs font-medium text-fg-primary">
                            {tc.name}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-fg-muted shrink-0">
                          {tc.verdict} · {Math.round(tc.execution_ms)}ms
                        </span>
                      </div>
                      {tc.message ? (
                        <p className="font-mono text-[11px] text-fg-secondary whitespace-pre-wrap">
                          {tc.message}
                        </p>
                      ) : null}
                      {tc.error ? (
                        <p className="font-mono text-[11px] text-fail whitespace-pre-wrap">
                          {tc.error}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>

                {latestRun.stdout ? (
                  <div className="space-y-1">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                      stdout {latestRun.stdout_truncated ? "(truncated)" : ""}
                    </div>
                    <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-[#0d0d10] p-2.5 font-mono text-[11px] text-fg-secondary whitespace-pre-wrap">
                      {latestRun.stdout}
                    </pre>
                  </div>
                ) : null}

                {latestRun.stderr ? (
                  <div className="space-y-1">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-fail">
                      stderr {latestRun.stderr_truncated ? "(truncated)" : ""}
                    </div>
                    <pre className="overflow-x-auto rounded-lg border border-fail/30 bg-[#0d0d10] p-2.5 font-mono text-[11px] text-fail/90 whitespace-pre-wrap">
                      {latestRun.stderr}
                    </pre>
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        {leftTab === "rubric" ? (
          <div className="space-y-2.5">
            <p className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
              Pinned snapshot rubric v{snapshot.rubricRevision}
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
                  <span className="font-mono text-[10px] text-accent-cyan">
                    {crit.required ? "REQ" : "OPT"}
                  </span>
                </div>
                <div className="font-mono text-[10px] text-fg-muted">
                  skill: {crit.skill_id}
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
            <div className="font-mono text-[10px] uppercase tracking-wider text-warn">
              Reference Solution ({session.solutionExposed ? "revealed" : "learning mode"})
            </div>
            <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-[#0d0d10] p-3 font-mono text-xs text-fg-primary leading-relaxed">
              <code>{snapshot.payload.solution_code || "No reference solution provided."}</code>
            </pre>
          </div>
        ) : null}
      </div>
    </section>
  );
}
