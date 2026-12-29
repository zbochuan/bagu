"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Lock,
  Terminal,
  XCircle,
} from "lucide-react";
import type {
  CardFixture,
  RunnerCaseResult,
  RunnerResult,
} from "@/core/contracts";
import { RunVerdictBadge } from "@/components/ui/Badges";
import { useLocale } from "@/components/lib/i18n";
import {
  describeFixtureValue,
  describePassCriteria,
  extractFixtureInputs,
  extractMismatchDiffs,
  formatShapeTuple,
  partitionFixtures,
  partitionRunResults,
  type MismatchDiffEntry,
} from "./test-case-metadata";

function MismatchDiffCard({ diff }: { diff: MismatchDiffEntry }) {
  return (
    <div className="rounded border border-fail/30 bg-[#0d0d10] p-2 space-y-1.5 font-mono text-[10px]">
      <div className="flex flex-wrap items-center justify-between gap-1 text-fg-muted">
        <span className="font-semibold text-fail">{diff.label}</span>
        {diff.meta ? <span>{diff.meta}</span> : null}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <div className="rounded border border-pass/25 bg-pass/10 px-2 py-1 min-w-0">
          <div className="text-[9px] uppercase tracking-wider text-pass/80">
            Expected
          </div>
          <div className="break-all text-pass font-medium">{diff.expected}</div>
        </div>
        <div className="rounded border border-fail/30 bg-fail/10 px-2 py-1 min-w-0">
          <div className="text-[9px] uppercase tracking-wider text-fail/80">
            Actual
          </div>
          <div className="break-all text-fail font-medium">{diff.actual}</div>
        </div>
      </div>
      {diff.mismatchedAxes && diff.mismatchedAxes.length > 0 ? (
        <div className="text-[10px] text-warn">
          Differing axis index: {diff.mismatchedAxes.join(", ")}
        </div>
      ) : null}
    </div>
  );
}

export function PublicFixtureList({ fixtures }: { fixtures: CardFixture[] }) {
  const { publicFixtures, hiddenFixtures } = partitionFixtures(fixtures);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-[11px] text-fg-muted">
        <span>
          <span className="font-medium text-fg-primary">
            {publicFixtures.length}
          </span>{" "}
          public case{publicFixtures.length === 1 ? "" : "s"}
          {hiddenFixtures.length > 0 ? (
            <>
              {" · "}
              <span className="font-medium text-warn">
                {hiddenFixtures.length}
              </span>{" "}
              hidden edge case{hiddenFixtures.length === 1 ? "" : "s"}
            </>
          ) : null}
        </span>
      </div>

      {publicFixtures.map((fx, idx) => {
        const inputs = extractFixtureInputs(fx);
        const expected =
          fx.expected !== undefined ? describeFixtureValue(fx.expected) : null;
        const criteria = describePassCriteria(fx);

        return (
          <div
            key={fx.id}
            className="rounded-lg border border-border-subtle bg-canvas/80 p-2.5 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-fg-muted">
                    #{idx + 1}
                  </span>
                  <span className="text-xs font-medium text-fg-primary break-words">
                    {fx.name}
                  </span>
                </div>
                {fx.description ? (
                  <p className="mt-0.5 text-[11px] text-fg-muted leading-snug">
                    {fx.description}
                  </p>
                ) : null}
              </div>
              {fx.seed !== null && fx.seed !== undefined ? (
                <span className="shrink-0 rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono text-[10px] text-fg-muted">
                  seed={fx.seed}
                </span>
              ) : null}
            </div>

            {inputs.length > 0 ? (
              <div className="space-y-1">
                <div className="font-mono text-[9px] uppercase tracking-wider text-fg-muted">
                  Inputs
                </div>
                <div className="rounded border border-border-subtle/80 bg-[#0d0d10] divide-y divide-border-subtle/60">
                  {inputs.map((entry) => (
                    <div
                      key={entry.label}
                      className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 px-2 py-1 font-mono text-[10px]"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-accent-cyan font-medium">
                          {entry.label}
                        </span>
                        {entry.value.shape ? (
                          <span className="rounded bg-accent/15 px-1 py-0 text-accent-hover">
                            {formatShapeTuple(entry.value.shape)}
                          </span>
                        ) : null}
                        {entry.value.dtype ? (
                          <span className="text-fg-muted">
                            {entry.value.dtype}
                          </span>
                        ) : null}
                      </div>
                      <span className="text-fg-secondary break-all">
                        {entry.value.preview}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {expected ? (
              <div className="flex flex-wrap items-baseline justify-between gap-2 rounded border border-pass/20 bg-pass/5 px-2 py-1 font-mono text-[10px]">
                <div className="flex items-center gap-1.5">
                  <span className="text-pass/90 uppercase text-[9px] tracking-wider">
                    Expected
                  </span>
                  {expected.shape ? (
                    <span className="rounded bg-pass/15 px-1 text-pass">
                      {formatShapeTuple(expected.shape)}
                    </span>
                  ) : null}
                </div>
                <span className="text-fg-secondary break-all">
                  {expected.preview}
                </span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-1">
              {criteria.map((c) => (
                <span
                  key={c}
                  className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono text-[9px] text-fg-muted"
                >
                  {c}
                </span>
              ))}
            </div>
          </div>
        );
      })}

      {hiddenFixtures.length > 0 ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-warn/35 bg-warn/5 px-3 py-2 text-[11px] text-fg-secondary">
          <div className="flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-warn shrink-0" />
            <span className="font-medium text-warn">Hidden Edge Cases</span>
          </div>
          <span className="font-mono text-[10px] text-fg-muted">
            {hiddenFixtures.length} case{hiddenFixtures.length === 1 ? "" : "s"} graded on Run Code
          </span>
        </div>
      ) : null}
    </div>
  );
}

function CaseResultCard({
  tc,
  highlighted = false,
}: {
  tc: RunnerCaseResult;
  highlighted?: boolean;
}) {
  const diffs = extractMismatchDiffs(tc);

  return (
    <div
      className={`rounded-lg border p-2.5 space-y-1.5 transition-all ${
        highlighted && !tc.passed
          ? "border-warn/60 bg-warn/10 ring-1 ring-warn/40"
          : "border-border-subtle bg-canvas/70"
      }`}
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

      {diffs.length > 0 ? (
        <div className="space-y-1.5 pt-0.5">
          {diffs.map((diff, i) => (
            <MismatchDiffCard key={`${diff.kind}-${i}`} diff={diff} />
          ))}
        </div>
      ) : null}

      {tc.message ? (
        <p className="font-mono text-[11px] text-fg-secondary whitespace-pre-wrap">
          {tc.message}
        </p>
      ) : null}
      {tc.error && tc.error !== tc.message ? (
        <p className="font-mono text-[11px] text-fail whitespace-pre-wrap">
          {tc.error}
        </p>
      ) : null}
    </div>
  );
}

export function TestRunPanel({
  fixtures,
  latestRun,
  inspectedRun,
  onClearInspectedRun,
  highlightRun = false,
}: {
  fixtures: CardFixture[];
  latestRun: RunnerResult | null;
  inspectedRun?: { runNumber: number; result: RunnerResult } | null;
  onClearInspectedRun?: () => void;
  highlightRun?: boolean;
}) {
  const { locale, t } = useLocale();
  const [showSpecs, setShowSpecs] = useState(false);
  const activeRun = inspectedRun?.result ?? latestRun;

  if (!activeRun) {
    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-border-subtle bg-canvas px-3 py-2.5 flex items-center gap-2.5">
          <Terminal className="h-4 w-4 text-fg-muted shrink-0" />
          <p className="text-[11px] text-fg-secondary">
            {locale === "zh" ? (
              <>
                首次运行前可预览公开测试用例。点击{" "}
                <span className="font-semibold text-pass">{t("arena.runCode")}</span> 或按{" "}
                <span className="kbd">⌘↵</span> 运行全部 {fixtures.length} 个测试。
              </>
            ) : (
              <>
                Previewing test cases before first run. Click{" "}
                <span className="font-semibold text-pass">Run Code</span> or press{" "}
                <span className="kbd">⌘↵</span> to grade all {fixtures.length} test case(s).
              </>
            )}
          </p>
        </div>
        <PublicFixtureList fixtures={fixtures} />
      </div>
    );
  }

  const { publicCases, hiddenSummary, topLevelError } = partitionRunResults(
    fixtures,
    activeRun,
  );

  return (
    <div className="space-y-3">
      {inspectedRun ? (
        <div className="flex items-center justify-between rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-[11px] text-accent-hover">
          <span>
            {locale === "zh"
              ? `正在查看第 ${inspectedRun.runNumber} 次运行记录`
              : `Viewing evidence from Run #${inspectedRun.runNumber}`}
          </span>
          {onClearInspectedRun ? (
            <button
              type="button"
              onClick={onClearInspectedRun}
              className="hover:underline"
            >
              {locale === "zh" ? "返回最新" : "Back to latest"}
            </button>
          ) : null}
        </div>
      ) : null}

      <div
        data-evidence-run="true"
        className={`flex items-center justify-between rounded-lg border px-3 py-2 transition-all ${
          highlightRun
            ? "border-accent bg-accent/10 ring-2 ring-accent/50"
            : "border-border-subtle bg-canvas"
        }`}
      >
        <div className="flex items-center gap-2">
          <RunVerdictBadge verdict={activeRun.verdict} />
          <span className="font-mono text-[11px] text-fg-secondary">
            {activeRun.cases.filter((c) => c.passed).length}/
            {activeRun.cases.length} passed
          </span>
        </div>
        <span className="font-mono text-[10px] text-fg-muted">
          exec {Math.round(activeRun.execution_ms)}ms
        </span>
      </div>

      {topLevelError ? (
        <pre className="overflow-x-auto rounded-lg border border-fail/35 bg-fail/10 p-3 font-mono text-[11px] text-fail whitespace-pre-wrap">
          {topLevelError}
        </pre>
      ) : null}

      <div className="space-y-2">
        {publicCases.map((tc) => (
          <CaseResultCard key={tc.id} tc={tc} highlighted={highlightRun} />
        ))}
      </div>

      {hiddenSummary.total > 0 ? (
        <div
          className={`flex items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2 text-[11px] ${
            hiddenSummary.failed > 0
              ? "border-fail/40 bg-fail/10 text-fail"
              : "border-pass/35 bg-pass/5 text-pass"
          }`}
        >
          <div className="flex items-center gap-1.5">
            {hiddenSummary.failed > 0 ? (
              <XCircle className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="font-medium">Hidden Edge Cases</span>
          </div>
          <span className="font-mono text-[10px]">
            {hiddenSummary.passed}/{hiddenSummary.total} passed
          </span>
        </div>
      ) : null}

      {activeRun.stdout ? (
        <div className="space-y-1">
          <div className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
            stdout {activeRun.stdout_truncated ? "(truncated)" : ""}
          </div>
          <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-[#0d0d10] p-2.5 font-mono text-[11px] text-fg-secondary whitespace-pre-wrap">
            {activeRun.stdout}
          </pre>
        </div>
      ) : null}

      {activeRun.stderr ? (
        <div className="space-y-1">
          <div className="font-mono text-[10px] uppercase tracking-wider text-fail">
            stderr {activeRun.stderr_truncated ? "(truncated)" : ""}
          </div>
          <pre className="overflow-x-auto rounded-lg border border-fail/30 bg-[#0d0d10] p-2.5 font-mono text-[11px] text-fail/90 whitespace-pre-wrap">
            {activeRun.stderr}
          </pre>
        </div>
      ) : null}

      <div className="border-t border-border-subtle pt-2">
        <button
          type="button"
          onClick={() => setShowSpecs((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] text-fg-muted hover:text-fg-primary"
        >
          {showSpecs ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
          Inspect public fixture specs
        </button>
        {showSpecs ? (
          <div className="mt-2">
            <PublicFixtureList fixtures={fixtures} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
