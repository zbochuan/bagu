"use client";

import React from "react";
import { BookOpen, Info, MessageSquare, Terminal } from "lucide-react";
import type { EvidenceTarget } from "./evidence-labels";

export function EvidencePill({
  target,
  onJump,
}: {
  target: EvidenceTarget;
  onJump?: (target: EvidenceTarget) => void;
}) {
  const Icon =
    target.kind === "message"
      ? MessageSquare
      : target.kind === "run"
        ? Terminal
        : target.kind === "observation" && target.eventType === "syntax_lookup"
          ? BookOpen
          : Info;

  const clickable =
    Boolean(onJump) && (target.kind === "message" || target.kind === "run");

  const tone =
    target.kind === "run"
      ? target.verdict === "AC"
        ? "border-pass/35 bg-pass/10 text-pass hover:bg-pass/20"
        : "border-warn/35 bg-warn/10 text-warn hover:bg-warn/20"
      : target.kind === "message"
        ? "border-accent/35 bg-accent/10 text-accent-hover hover:bg-accent/20"
        : "border-border-subtle bg-elevated text-fg-secondary";

  if (clickable) {
    return (
      <button
        type="button"
        onClick={() => onJump?.(target)}
        title={target.detail ?? target.label}
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${tone}`}
      >
        <Icon className="h-2.5 w-2.5 shrink-0" />
        <span>{target.label}</span>
      </button>
    );
  }

  return (
    <span
      title={target.detail ?? target.label}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${tone}`}
    >
      <Icon className="h-2.5 w-2.5 shrink-0" />
      <span>{target.label}</span>
    </span>
  );
}
