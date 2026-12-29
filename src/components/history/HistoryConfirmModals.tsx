"use client";
// @see doc/subsystems/web-arenas.md

import React from "react";
import { AlertTriangle } from "lucide-react";

export interface DiscardDraftModalProps {
  target: { id: string; title: string; version: number } | null;
  onCancel: () => void;
  onConfirm: (id: string, version: number) => void;
}

export function DiscardDraftModal({
  target,
  onCancel,
  onConfirm,
}: DiscardDraftModalProps) {
  if (!target) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-xl border border-border-strong bg-surface p-5 space-y-4">
        <div className="flex items-center gap-2 text-warn">
          <AlertTriangle className="h-4 w-4" />
          <h3 className="text-sm font-semibold">Discard unfinished draft?</h3>
        </div>
        <p className="text-xs text-fg-secondary leading-relaxed">
          This removes the unfinished draft for{" "}
          <strong className="text-fg-primary">{target.title}</strong> along with its draft
          code, messages, and test runs. Completed sessions and{" "}
          <strong className="text-fg-primary">FSRS review history are untouched</strong>.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-border-strong bg-elevated px-3 py-1.5 text-xs text-fg-secondary hover:text-fg-primary"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(target.id, target.version)}
            className="rounded-md bg-warn px-3 py-1.5 text-xs font-semibold text-canvas hover:bg-warn/90"
          >
            Discard Draft
          </button>
        </div>
      </div>
    </div>
  );
}

export interface DeleteEvidenceModalProps {
  targetId: string | null;
  onCancel: () => void;
  onConfirm: (sessionId?: string) => void;
}

export function DeleteEvidenceModal({
  targetId,
  onCancel,
  onConfirm,
}: DeleteEvidenceModalProps) {
  if (!targetId) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-xl border border-border-strong bg-surface p-5 space-y-4">
        <div className="flex items-center gap-2 text-fail">
          <AlertTriangle className="h-4 w-4" />
          <h3 className="text-sm font-semibold">
            {targetId === "__ALL__"
              ? "Delete all raw evidence?"
              : "Delete raw evidence for this session?"}
          </h3>
        </div>
        <p className="text-xs text-fg-secondary leading-relaxed">
          This clears code and answer drafts, test results, messages and the cached
          debrief. Saved grades are marked unverifiable. Your{" "}
          <strong className="text-fg-primary">
            FSRS review history and scheduling intervals are preserved
          </strong>
          .
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-border-strong bg-elevated px-3 py-1.5 text-xs text-fg-secondary hover:text-fg-primary"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(targetId === "__ALL__" ? undefined : targetId)}
            className="rounded-md bg-fail px-3 py-1.5 text-xs font-semibold text-white hover:bg-fail/90"
          >
            Delete Evidence (Keep FSRS)
          </button>
        </div>
      </div>
    </div>
  );
}
