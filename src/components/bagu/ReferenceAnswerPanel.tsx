"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  EyeOff,
  Mic,
  Sparkles,
} from "lucide-react";
import type { BaguReferenceAnswer } from "@/core/contracts";
import { useLocale } from "@/components/lib/i18n";
import { MarkdownView } from "@/components/ui/MarkdownView";

export interface ReferenceAnswerPanelProps {
  referenceAnswer: BaguReferenceAnswer;
  contextLabel: string;
  defaultOpen?: boolean;
  action?: React.ReactNode;
}

const SCRIPT_STEPS = [
  {
    key: "conclusion" as const,
    step: "1",
    title: "1-Sentence Conclusion",
    subtitleEn: "One-sentence takeaway · ~10s",
    subtitleZh: "一句话结论 · ~10s",
    accent: "border-accent/40 bg-accent/5 text-accent-hover",
  },
  {
    key: "mechanism" as const,
    step: "2",
    title: "Core Mechanism & Math",
    subtitleEn: "Core mechanism & math · ~50s",
    subtitleZh: "核心机制与算账 · ~50s",
    accent: "border-accent-cyan/40 bg-accent-cyan/5 text-accent-cyan",
  },
  {
    key: "tradeoffs" as const,
    step: "3",
    title: "Engineering Trade-offs",
    subtitleEn: "Trade-offs & edge cases · ~30s",
    subtitleZh: "工程权衡与边界 · ~30s",
    accent: "border-pass/40 bg-pass/5 text-pass",
  },
];

export function ReferenceAnswerPanel({
  referenceAnswer,
  contextLabel,
  defaultOpen = true,
  action,
}: ReferenceAnswerPanelProps) {
  const { locale } = useLocale();
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-xl border border-accent-cyan/30 bg-surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-elevated/40 px-4 py-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 text-left min-w-0"
        >
          {open ? (
            <ChevronDown className="h-4 w-4 text-accent-cyan shrink-0" />
          ) : (
            <ChevronRight className="h-4 w-4 text-fg-muted shrink-0" />
          )}
          <BookOpenCheck className="h-4 w-4 text-accent-cyan shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-fg-primary">
              Reference Model Answer &amp; 90s Spoken Script
            </div>
            <div className="font-mono text-[10px] text-fg-muted">
              {contextLabel}
            </div>
          </div>
        </button>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>

      {open ? (
        <div className="p-5 space-y-5">
          {/* Core Intuition */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-accent-cyan">
              <Sparkles className="h-3.5 w-3.5" />
              Core Intuition
            </div>
            <div className="rounded-lg border border-border-subtle bg-canvas/70 px-4 py-3">
              <MarkdownView content={referenceAnswer.intuition} />
            </div>
          </div>

          {/* Architecture / Mental Model Diagram */}
          {referenceAnswer.diagram ? (
            <div className="overflow-hidden rounded-lg border border-border-subtle bg-[#0d0d10]">
              <div className="border-b border-border-subtle bg-elevated/60 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                {referenceAnswer.diagram_format === "mermaid"
                  ? "Diagram (Mermaid)"
                  : "Mental Model Diagram (ASCII)"}
              </div>
              <pre className="overflow-x-auto p-3.5 font-mono text-[11px] leading-relaxed text-fg-primary">
                <code>{referenceAnswer.diagram.trimEnd()}</code>
              </pre>
            </div>
          ) : null}

          {/* 90s Spoken Model Answer */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-accent-hover">
              <Mic className="h-3.5 w-3.5" />
              90-Second Spoken Model Answer
            </div>
            <div className="space-y-2.5">
              {SCRIPT_STEPS.map(({ key, step, title, subtitleEn, subtitleZh, accent }) => (
                <div
                  key={key}
                  className={`rounded-lg border-l-2 border border-border-subtle px-4 py-3 ${accent}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold text-fg-primary">
                      {step}. {title}
                    </span>
                    <span className="font-mono text-[10px] text-fg-muted">
                      {locale === "zh" ? subtitleZh : subtitleEn}
                    </span>
                  </div>
                  <div className="text-fg-secondary">
                    <MarkdownView content={referenceAnswer.spoken_script[key]} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Common Pitfalls Comparison */}
          {referenceAnswer.pitfalls.length > 0 ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-warn">
                <EyeOff className="h-3.5 w-3.5" />
                Common Pitfalls vs. High-Score Framing
              </div>
              <div className="space-y-2">
                {referenceAnswer.pitfalls.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 md:grid-cols-2 gap-2 rounded-lg border border-border-subtle bg-canvas/50 p-3"
                  >
                    <div className="flex items-start gap-2 rounded-md border border-fail/25 bg-fail/5 px-3 py-2">
                      <AlertTriangle className="h-3.5 w-3.5 text-fail mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-mono text-[9px] uppercase tracking-wider text-fail mb-0.5">
                          Avoid Saying
                        </div>
                        <p className="text-xs text-fg-secondary leading-relaxed">
                          {item.pitfall}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2 rounded-md border border-pass/25 bg-pass/5 px-3 py-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-pass mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-mono text-[9px] uppercase tracking-wider text-pass mb-0.5">
                          Say Instead
                        </div>
                        <p className="text-xs text-fg-secondary leading-relaxed">
                          {item.better}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
