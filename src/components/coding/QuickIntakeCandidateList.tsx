"use client";

import React from "react";
import { Trash2 } from "lucide-react";
import type { Difficulty } from "@/core/contracts";
import {
  BAGU_DOMAINS,
  MAX_CRITERIA_LINES,
  splitCriteriaLines,
  type QuickIntakeCardInput,
} from "@/core/content/intake-types";

export interface CandidateDraft extends QuickIntakeCardInput {
  selected: boolean;
  localId: string;
}

export interface QuickIntakeCandidateListProps {
  candidates: CandidateDraft[];
  onUpdate: (localId: string, patch: Partial<CandidateDraft>) => void;
  onRemove: (localId: string) => void;
}

function previewSlugLabel(question: string, explicitSlug?: string): string {
  if (explicitSlug && explicitSlug.trim()) return `content/bagu/${explicitSlug.trim()}.md`;
  const rough = question
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 57);
  return rough.length >= 3
    ? `content/bagu/${rough}.md`
    : "content/bagu/bagu-<auto>.md";
}

export function QuickIntakeCandidateList({
  candidates,
  onUpdate,
  onRemove,
}: QuickIntakeCandidateListProps) {
  if (candidates.length === 0) return null;

  const selectedCount = candidates.filter((c) => c.selected).length;

  return (
    <div className="space-y-3 pt-2 border-t border-border-subtle">
      <p className="text-xs font-medium text-fg-primary">
        Candidate Cards ({selectedCount}/{candidates.length} selected) — review every field before saving
      </p>
      {candidates.map((cand, idx) => {
        const criteriaCount = splitCriteriaLines(cand.keyCriteria).length;
        const overLimit = criteriaCount > MAX_CRITERIA_LINES;
        return (
          <div
            key={cand.localId}
            className="rounded-lg border border-border-strong bg-elevated p-3 space-y-2.5 text-xs"
          >
            <div className="flex items-start gap-2">
              <input
                type="checkbox"
                aria-label={`Select candidate ${idx + 1}`}
                checked={cand.selected}
                onChange={(e) => onUpdate(cand.localId, { selected: e.target.checked })}
                className="mt-1"
              />
              <div className="flex-1 min-w-0 space-y-1">
                <input
                  type="text"
                  aria-label={`Candidate ${idx + 1} question`}
                  value={cand.question}
                  onChange={(e) => onUpdate(cand.localId, { question: e.target.value })}
                  className="w-full rounded border border-border-subtle bg-surface px-2 py-1 text-sm font-medium text-fg-primary"
                />
                <div className="font-mono text-[10px] text-fg-muted truncate">
                  Target: {previewSlugLabel(cand.question, cand.slug)}
                </div>
              </div>
              <button
                type="button"
                aria-label="Remove candidate"
                onClick={() => onRemove(cand.localId)}
                className="p-1 text-fg-muted hover:text-fail"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-fg-secondary">
                <span>Key scoring criteria (one per line)</span>
                <span className={`font-mono ${overLimit ? "text-fail font-semibold" : "text-fg-muted"}`}>
                  {criteriaCount}/{MAX_CRITERIA_LINES}
                </span>
              </div>
              <textarea
                rows={3}
                aria-label={`Candidate ${idx + 1} criteria`}
                value={cand.keyCriteria}
                onChange={(e) => onUpdate(cand.localId, { keyCriteria: e.target.value })}
                className={`w-full rounded border bg-surface px-2 py-1 font-mono text-[11px] text-fg-primary ${
                  overLimit ? "border-fail" : "border-border-subtle"
                }`}
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-fg-secondary">
                <span>Reference notes (stored as on-demand hint, hidden on turn 1)</span>
                {cand.referenceNotes ? (
                  <button
                    type="button"
                    onClick={() => onUpdate(cand.localId, { referenceNotes: "" })}
                    className="text-fail hover:underline"
                  >
                    Discard notes
                  </button>
                ) : null}
              </div>
              <textarea
                rows={2}
                aria-label={`Candidate ${idx + 1} reference notes`}
                value={cand.referenceNotes ?? ""}
                onChange={(e) => onUpdate(cand.localId, { referenceNotes: e.target.value })}
                placeholder="No reference notes"
                className="w-full rounded border border-border-subtle bg-surface px-2 py-1 text-[11px] text-fg-primary placeholder:text-fg-muted"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <label className="space-y-0.5 text-fg-secondary">
                <span>Domain</span>
                <select
                  value={cand.domain ?? "transformers"}
                  onChange={(e) => onUpdate(cand.localId, { domain: e.target.value })}
                  className="w-full rounded border border-border-subtle bg-surface px-1.5 py-1 text-fg-primary"
                >
                  {BAGU_DOMAINS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                  {!BAGU_DOMAINS.includes((cand.domain ?? "") as (typeof BAGU_DOMAINS)[number]) && cand.domain ? (
                    <option value={cand.domain}>{cand.domain}</option>
                  ) : null}
                </select>
              </label>
              <label className="space-y-0.5 text-fg-secondary">
                <span>Difficulty</span>
                <select
                  value={cand.difficulty ?? "medium"}
                  onChange={(e) => onUpdate(cand.localId, { difficulty: e.target.value as Difficulty })}
                  className="w-full rounded border border-border-subtle bg-surface px-1.5 py-1 text-fg-primary"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </label>
              <label className="space-y-0.5 text-fg-secondary">
                <span>Time (min)</span>
                <input
                  type="number"
                  min={3}
                  max={90}
                  value={cand.timeBudgetMin ?? 15}
                  onChange={(e) => onUpdate(cand.localId, { timeBudgetMin: Number(e.target.value) || 15 })}
                  className="w-full rounded border border-border-subtle bg-surface px-1.5 py-1 text-fg-primary"
                />
              </label>
              <label className="space-y-0.5 text-fg-secondary">
                <span>Tags (comma-sep)</span>
                <input
                  type="text"
                  value={(cand.tags ?? []).join(", ")}
                  onChange={(e) =>
                    onUpdate(cand.localId, {
                      tags: e.target.value
                        .split(",")
                        .map((t) => t.trim())
                        .filter(Boolean)
                        .slice(0, 10),
                    })
                  }
                  placeholder="kv-cache, vllm"
                  className="w-full rounded border border-border-subtle bg-surface px-1.5 py-1 font-mono text-fg-primary placeholder:text-fg-muted"
                />
              </label>
            </div>
          </div>
        );
      })}
    </div>
  );
}
