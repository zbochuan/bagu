"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Compass } from "lucide-react";
import {
  EMPTY_ALIGNMENT,
  hasAlignmentContent,
  readAlignment,
  writeAlignment,
  type PreCodingAlignment,
} from "./editor-preferences";

export interface PreCodingAlignmentStripProps {
  sessionId: string;
  readOnly?: boolean;
  defaultOpen?: boolean;
}

export function PreCodingAlignmentStrip({
  sessionId,
  readOnly = false,
  defaultOpen = false,
}: PreCodingAlignmentStripProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [alignment, setAlignment] = useState<PreCodingAlignment>(EMPTY_ALIGNMENT);

  useEffect(() => {
    setAlignment(readAlignment(sessionId));
  }, [sessionId]);

  function update(patch: Partial<PreCodingAlignment>) {
    setAlignment((prev) => {
      const next = { ...prev, ...patch };
      writeAlignment(sessionId, next);
      return next;
    });
  }

  const filled = hasAlignmentContent(alignment);

  return (
    <div className="shrink-0 border-b border-border-subtle bg-surface/80">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[11px] text-fg-secondary hover:bg-hover/60 hover:text-fg-primary transition-colors"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 text-fg-muted shrink-0" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-fg-muted shrink-0" />
          )}
          <Compass className="h-3.5 w-3.5 text-accent-cyan shrink-0" />
          <span className="font-medium whitespace-nowrap">
            Pre-Coding 60s Alignment
          </span>
          <span className="font-mono text-[10px] text-fg-muted hidden sm:inline whitespace-nowrap">
            (optional)
          </span>
          {!open && filled ? (
            <span className="truncate font-mono text-[10px] text-accent-cyan ml-1">
              {[
                alignment.shapeChain.trim(),
                alignment.timeComplexity.trim()
                  ? `T:${alignment.timeComplexity.trim()}`
                  : "",
                alignment.spaceComplexity.trim()
                  ? `S:${alignment.spaceComplexity.trim()}`
                  : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          ) : !open ? (
            <span className="truncate text-[10px] text-fg-muted ml-1 hidden md:inline">
              Jot down tensor shape chain &amp; complexity before coding
            </span>
          ) : null}
        </div>
        {filled ? (
          <span className="h-1.5 w-1.5 rounded-full bg-pass shrink-0" title="Alignment notes saved" />
        ) : null}
      </button>

      {open ? (
        <div className="grid grid-cols-1 gap-2 border-t border-border-subtle/70 bg-canvas/70 px-3 py-2 sm:grid-cols-12">
          <label className="sm:col-span-6 block space-y-0.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
              Shape Chain
            </span>
            <input
              type="text"
              disabled={readOnly}
              value={alignment.shapeChain}
              onChange={(e) => update({ shapeChain: e.target.value })}
              placeholder="(B,H,Sq,dk) @ (B,H,dk,Sk) -> (B,H,Sq,Sk) -> (B,H,Sq,dv)"
              className="w-full rounded border border-border-subtle bg-surface px-2 py-1 font-mono text-[11px] text-fg-primary placeholder:text-fg-muted/70 focus:border-accent-cyan focus:outline-none disabled:opacity-60"
            />
          </label>
          <label className="sm:col-span-3 block space-y-0.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
              Time
            </span>
            <input
              type="text"
              disabled={readOnly}
              value={alignment.timeComplexity}
              onChange={(e) => update({ timeComplexity: e.target.value })}
              placeholder="O(B·H·Sq·Sk·dk)"
              className="w-full rounded border border-border-subtle bg-surface px-2 py-1 font-mono text-[11px] text-fg-primary placeholder:text-fg-muted/70 focus:border-accent-cyan focus:outline-none disabled:opacity-60"
            />
          </label>
          <label className="sm:col-span-3 block space-y-0.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
              Space
            </span>
            <input
              type="text"
              disabled={readOnly}
              value={alignment.spaceComplexity}
              onChange={(e) => update({ spaceComplexity: e.target.value })}
              placeholder="O(B·H·Sq·Sk)"
              className="w-full rounded border border-border-subtle bg-surface px-2 py-1 font-mono text-[11px] text-fg-primary placeholder:text-fg-muted/70 focus:border-accent-cyan focus:outline-none disabled:opacity-60"
            />
          </label>
          <label className="sm:col-span-12 block space-y-0.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
              Edge Cases / Numerical Stability
            </span>
            <input
              type="text"
              disabled={readOnly}
              value={alignment.edgeCases}
              onChange={(e) => update({ edgeCases: e.target.value })}
              placeholder="e.g. subtract row-wise max before exp, handle bool/additive mask broadcast"
              className="w-full rounded border border-border-subtle bg-surface px-2 py-1 font-mono text-[11px] text-fg-primary placeholder:text-fg-muted/70 focus:border-accent-cyan focus:outline-none disabled:opacity-60"
            />
          </label>
        </div>
      ) : null}
    </div>
  );
}
