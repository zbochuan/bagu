"use client";

import React, { useState } from "react";
import { BookOpen, ChevronDown, ChevronRight, Lock, Search, X } from "lucide-react";
import type { AssistLevel, Cheatsheet } from "@/core/contracts";
import { MarkdownView } from "@/components/ui/MarkdownView";

export interface CheatsheetDrawerProps {
  open: boolean;
  onClose: () => void;
  cheatsheets: Cheatsheet[];
  referencedIds: string[];
  assistLevel: AssistLevel;
  onLookup: (cheatsheetId: string, title: string) => void;
}

function matchesCheatsheetRef(cs: Cheatsheet, referencedIds: string[]): boolean {
  return referencedIds.some(
    (ref) =>
      ref === cs.id ||
      ref === cs.contentPath ||
      ref === `${cs.id}.md` ||
      ref.endsWith(`/${cs.id}.md`),
  );
}

export function CheatsheetDrawer({
  open,
  onClose,
  cheatsheets,
  referencedIds,
  assistLevel,
  onLookup,
}: CheatsheetDrawerProps) {
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [lookupCount, setLookupCount] = useState(0);

  if (!open) return null;

  const isLocked = assistLevel === "L3";

  const sorted = [...cheatsheets].sort((a, b) => {
    const aRef = matchesCheatsheetRef(a, referencedIds) ? 0 : 1;
    const bRef = matchesCheatsheetRef(b, referencedIds) ? 0 : 1;
    if (aRef !== bRef) return aRef - bRef;
    return a.title.localeCompare(b.title);
  });

  const filtered = sorted.filter((cs) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      cs.title.toLowerCase().includes(q) ||
      cs.domain.toLowerCase().includes(q) ||
      cs.tags.some((t) => t.toLowerCase().includes(q)) ||
      cs.bodyMarkdown.toLowerCase().includes(q)
    );
  });

  const handleToggle = (cs: Cheatsheet) => {
    if (expandedId === cs.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(cs.id);
    setLookupCount((c) => c + 1);
    onLookup(cs.id, cs.title);
  };

  return (
    <aside className="flex h-full w-80 lg:w-96 shrink-0 flex-col border-l border-border-subtle bg-surface">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-border-subtle px-3">
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen className="h-3.5 w-3.5 text-accent-cyan shrink-0" />
          <span className="text-xs font-semibold text-fg-primary truncate">
            Cheatsheets
          </span>
          <span className="rounded bg-elevated border border-border-subtle px-1.5 py-0.5 font-mono text-[10px] text-fg-muted">
            {lookupCount} lookup{lookupCount === 1 ? "" : "s"}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-fg-muted hover:bg-hover hover:text-fg-primary"
          aria-label="Close cheatsheet drawer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {isLocked ? (
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
          <Lock className="h-7 w-7 text-fg-muted mb-3" />
          <p className="text-sm font-medium text-fg-primary mb-1">
            Hidden in L3 Bare mode
          </p>
          <p className="text-xs text-fg-secondary leading-relaxed">
            Switch to <span className="font-mono text-accent-cyan">L1 Rehab</span> or{" "}
            <span className="font-mono text-accent-cyan">L2 OA</span> to access
            instrumented syntax cheatsheets. (Switching preserves your Vim state.)
          </p>
        </div>
      ) : (
        <>
          <div className="border-b border-border-subtle p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-muted" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter cheatsheets..."
                className="w-full rounded-md border border-border-subtle bg-canvas py-1.5 pl-8 pr-2.5 text-xs text-fg-primary placeholder:text-fg-muted focus:border-accent focus:outline-none"
              />
            </div>
            <p className="mt-1.5 font-mono text-[10px] text-fg-muted">
              Opening an entry logs a <span className="text-warn">syntax_lookup</span>{" "}
              observation (never auto-activates a weakness alone).
            </p>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-border-subtle">
            {filtered.length === 0 ? (
              <div className="p-6 text-center text-xs text-fg-muted">
                No cheatsheets match your filter.
              </div>
            ) : (
              filtered.map((cs) => {
                const isExpanded = expandedId === cs.id;
                const isRef = matchesCheatsheetRef(cs, referencedIds);
                return (
                  <div key={cs.id}>
                    <button
                      type="button"
                      onClick={() => handleToggle(cs)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-hover/50 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-accent-hover" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-medium text-fg-primary">
                              {cs.title}
                            </span>
                            {isRef ? (
                              <span className="shrink-0 rounded bg-accent-cyan/15 border border-accent-cyan/30 px-1 py-0.2 font-mono text-[9px] text-accent-cyan">
                                REF
                              </span>
                            ) : null}
                          </div>
                          <span className="font-mono text-[10px] text-fg-muted">
                            {cs.domain}
                          </span>
                        </div>
                      </div>
                    </button>
                    {isExpanded ? (
                      <div className="border-t border-border-subtle/60 bg-canvas/60 px-3 py-3">
                        <MarkdownView content={cs.bodyMarkdown} />
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </aside>
  );
}
