"use client";

import { Loader2, ShieldCheck } from "lucide-react";
import type { FsrsRating } from "@/core/contracts";
import { formatIntervalDays } from "@/components/lib/ui-types";

import type { DebriefPanelProps } from "./DebriefPanel";

export const RATING_OPTIONS: Array<{
  rating: FsrsRating;
  key: string;
  label: string;
  color: string;
}> = [
  {
    rating: "again",
    key: "1",
    label: "Again",
    color: "border-fail/40 bg-fail/10 text-fail hover:bg-fail/20",
  },
  {
    rating: "hard",
    key: "2",
    label: "Hard",
    color: "border-warn/40 bg-warn/10 text-warn hover:bg-warn/20",
  },
  {
    rating: "good",
    key: "3",
    label: "Good",
    color: "border-pass/40 bg-pass/10 text-pass hover:bg-pass/20",
  },
  {
    rating: "easy",
    key: "4",
    label: "Easy",
    color: "border-info/40 bg-info/10 text-info hover:bg-info/20",
  },
];

type RatingProps = Pick<DebriefPanelProps,
  "mode" | "isCompleted" | "completing" | "suggestedRating" | "userFinalRating" | "debrief" | "fsrsPreview" | "secondaryFinishAction"
> & {
  selectedRating: FsrsRating | null;
  setSelectedRating: (rating: FsrsRating) => void;
  handleConfirm: (skip: boolean) => void;
};

export function RatingPanel({
  mode, isCompleted, completing, suggestedRating, userFinalRating, debrief,
  fsrsPreview, selectedRating, setSelectedRating, secondaryFinishAction = false, handleConfirm,
}: RatingProps) {
  return (
    <div className="rounded-lg border border-border-subtle bg-elevated/40 p-3.5 space-y-3">
      {mode === "learning" ? (
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 text-info mt-0.5 shrink-0" />
            <div>
              <div className="text-xs font-semibold text-fg-primary">
                Learning Mode — FSRS Rating Disabled
              </div>
              <p className="text-[11px] text-fg-secondary">
                Learning sessions allow free hints and solution reveals and never write FSRS recall ratings.
              </p>
            </div>
          </div>
          {!isCompleted ? (
            <button
              type="button"
              disabled={completing}
              onClick={() => handleConfirm(true)}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-50 transition-colors ${
                secondaryFinishAction
                  ? "border border-border-strong bg-elevated text-fg-primary hover:bg-hover"
                  : "bg-accent text-white hover:bg-accent-hover"
              }`}
            >
              {completing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Finish Session
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-fg-primary">
                Confirm FSRS Recall Rating
              </div>
              <p className="text-[11px] text-fg-muted">
                Human-in-the-loop: checklist verdicts never map directly to FSRS. Press{" "}
                <span className="kbd">1</span>–<span className="kbd">4</span> to pick,{" "}
                <span className="kbd">Enter</span> to confirm.
              </p>
            </div>
            {suggestedRating ? (
              <span className="rounded border border-accent/35 bg-accent/10 px-2 py-0.5 font-mono text-[10px] text-accent-hover">
                AI suggests: {suggestedRating.toUpperCase()}
              </span>
            ) : null}
          </div>

          {debrief?.suggestedRatingReason ? (
            <p className="text-xs text-fg-secondary italic border-l-2 border-accent/40 pl-2.5">
              {debrief.suggestedRatingReason}
            </p>
          ) : null}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {RATING_OPTIONS.map(({ rating, key, label, color }) => {
              const selected = selectedRating === rating;
              const preview = fsrsPreview?.[rating];
              return (
                <button
                  key={rating}
                  type="button"
                  disabled={isCompleted}
                  onClick={() => setSelectedRating(rating)}
                  className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-all ${
                    selected
                      ? `${color} ring-2 ring-accent/50`
                      : "border-border-subtle bg-canvas text-fg-secondary hover:border-border-strong hover:text-fg-primary"
                  } disabled:opacity-60`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="text-xs font-semibold">{label}</span>
                    <span className="kbd">{key}</span>
                  </div>
                  <span className="mt-1 font-mono text-[10px] opacity-80">
                    {preview ? `next: ${formatIntervalDays(preview.scheduledDays)}` : "schedule"}
                  </span>
                </button>
              );
            })}
          </div>

          {!isCompleted ? (
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={completing}
                onClick={() => handleConfirm(true)}
                className="rounded-md border border-border-strong bg-elevated px-3 py-1.5 text-xs font-medium text-fg-secondary hover:text-fg-primary hover:bg-hover disabled:opacity-50"
              >
                Complete without rating
              </button>
              <button
                type="button"
                disabled={completing || !selectedRating}
                onClick={() => handleConfirm(false)}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
              >
                {completing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Confirm &amp; Complete{selectedRating ? ` (${selectedRating})` : ""}
              </button>
            </div>
          ) : (
            <p className="font-mono text-[11px] text-pass">
              Saved final rating: {userFinalRating ? userFinalRating.toUpperCase() : "SKIPPED (no FSRS write)"}
            </p>
          )}
        </>
      )}
    </div>
  );
}
