"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight, Loader2, Play, RotateCcw, Terminal } from "lucide-react";
import type { RunVerdict } from "@/core/contracts";
import { apiPost } from "@/components/lib/api-client";

export interface ScratchpadResult {
  verdict: RunVerdict;
  phase: string;
  execution_ms: number;
  stdout: string;
  stderr: string;
  stdout_truncated: boolean;
  stderr_truncated: boolean;
  error: string | null;
}

export interface ScratchpadState {
  open: boolean;
  snippet: string;
  result: ScratchpadResult | null;
  reqError: string | null;
}

export interface ScratchpadPanelProps {
  sessionId: string;
  code: string;
  state: ScratchpadState;
  onChange: (patch: Partial<ScratchpadState>) => void;
  onReset: () => void;
  disabled?: boolean;
}

export function ScratchpadPanel({
  sessionId,
  code,
  state,
  onChange,
  onReset,
  disabled = false,
}: ScratchpadPanelProps) {
  const [running, setRunning] = useState(false);

  async function handleRunScratchpad() {
    if (!state.snippet.trim() || running || disabled) return;
    setRunning(true);
    onChange({ reqError: null });
    try {
      const res = await apiPost<ScratchpadResult>(
        `/api/sessions/${encodeURIComponent(sessionId)}/scratchpad`,
        { code, snippet: state.snippet },
      );
      onChange({ result: res, reqError: null });
    } catch (err) {
      onChange({
        reqError:
          err instanceof Error ? err.message : "Scratchpad execution failed",
      });
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="rounded-lg border border-border-subtle bg-canvas/60 overflow-hidden">
      <button
        type="button"
        aria-expanded={state.open}
        onClick={() => onChange({ open: !state.open })}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-fg-secondary hover:bg-hover/50 hover:text-fg-primary transition-colors"
      >
        <div className="flex items-center gap-1.5">
          {state.open ? (
            <ChevronDown className="h-3.5 w-3.5 text-fg-muted" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-fg-muted" />
          )}
          <Terminal className="h-3.5 w-3.5 text-accent-cyan" />
          <span>Custom Scratchpad</span>
        </div>
        <span className="font-mono text-[10px] text-fg-muted">
          ungraded stdout &amp; shapes
        </span>
      </button>

      {state.open ? (
        <div className="border-t border-border-subtle p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[10px] text-fg-muted">
            <span>
              Runs against your editor code as a trusted local Python process
              (with your user file and network permissions), without affecting
              session stage or FSRS. Only run code you trust. Use{" "}
              <code className="font-mono text-accent-cyan">show(name, x)</code>{" "}
              to print tensor shapes.
            </span>
          </div>

          <textarea
            rows={6}
            value={state.snippet}
            disabled={disabled}
            onChange={(e) => onChange({ snippet: e.target.value })}
            spellCheck={false}
            aria-label="Custom scratchpad Python snippet"
            className="w-full resize-y rounded-md border border-border-subtle bg-[#0d0d10] p-2 font-mono text-[11px] text-fg-primary focus:border-accent-cyan focus:outline-none disabled:opacity-60"
          />

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-fg-muted hover:bg-hover hover:text-fg-primary"
            >
              <RotateCcw className="h-3 w-3" />
              Reset sample
            </button>
            <button
              type="button"
              disabled={running || disabled || !state.snippet.trim()}
              onClick={() => void handleRunScratchpad()}
              className="inline-flex items-center gap-1.5 rounded-md border border-accent-cyan/40 bg-accent-cyan/15 px-2.5 py-1 text-[11px] font-semibold text-accent-cyan hover:bg-accent-cyan/25 disabled:opacity-50 transition-colors"
            >
              {running ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Play className="h-3 w-3" />
              )}
              Run Scratchpad
            </button>
          </div>

          {state.reqError ? (
            <pre className="overflow-x-auto rounded border border-fail/35 bg-fail/10 p-2 font-mono text-[10px] text-fail whitespace-pre-wrap">
              {state.reqError}
            </pre>
          ) : null}

          {state.result ? (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between font-mono text-[10px] text-fg-muted">
                <span
                  className={
                    state.result.verdict === "AC" ? "text-pass" : "text-fail"
                  }
                >
                  {state.result.verdict === "AC" ? "OK" : state.result.verdict}
                </span>
                <span>{Math.round(state.result.execution_ms)}ms</span>
              </div>
              {state.result.stdout ? (
                <pre className="overflow-x-auto rounded border border-border-subtle bg-[#0d0d10] p-2 font-mono text-[11px] text-pass whitespace-pre-wrap">
                  {state.result.stdout}
                </pre>
              ) : null}
              {state.result.error ? (
                <pre className="overflow-x-auto rounded border border-fail/35 bg-fail/10 p-2 font-mono text-[10px] text-fail whitespace-pre-wrap">
                  {state.result.error}
                </pre>
              ) : null}
              {state.result.stderr ? (
                <pre className="overflow-x-auto rounded border border-fail/30 bg-[#0d0d10] p-2 font-mono text-[10px] text-fail/90 whitespace-pre-wrap">
                  {state.result.stderr}
                </pre>
              ) : null}
              {!state.result.stdout &&
              !state.result.error &&
              !state.result.stderr ? (
                <p className="font-mono text-[10px] text-fg-muted">
                  (no stdout produced)
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
