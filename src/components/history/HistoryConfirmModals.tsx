"use client";
// @see doc/subsystems/web-arenas.md

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { useLocale } from "@/components/lib/i18n";

function HistoryConfirmation({
  title,
  children,
  confirmLabel,
  tone,
  onCancel,
  onConfirm,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  tone: "warn" | "fail";
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const { locale } = useLocale();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    // Close before the element is removed so the browser can restore focus.
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={onCancel}
      className="m-auto w-full max-w-md rounded-xl border border-border-strong bg-surface p-5 space-y-4 backdrop:bg-black/70"
    >
      <div className={`flex items-center gap-2 ${tone === "warn" ? "text-warn" : "text-fail"}`}>
        <AlertTriangle aria-hidden="true" className="h-4 w-4" />
        <h3 id={titleId} className="text-sm font-semibold">{title}</h3>
      </div>
      <p id={descriptionId} className="text-xs text-fg-secondary leading-relaxed wrap-anywhere">
        {children}
      </p>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          autoFocus
          onClick={onCancel}
          className="rounded-md border border-border-strong bg-elevated px-3 py-1.5 text-xs text-fg-secondary hover:text-fg-primary"
        >
          {locale === "zh" ? "取消" : "Cancel"}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`rounded-md px-3 py-1.5 text-xs font-semibold text-canvas ${
            tone === "warn" ? "bg-warn hover:bg-warn/90" : "bg-fail hover:bg-fail/90"
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}

export interface DiscardDraftModalProps {
  target: { id: string; title: string; version: number } | null;
  onCancel: () => void;
  onConfirm: (id: string, version: number) => void;
}

export function DiscardDraftModal({ target, onCancel, onConfirm }: DiscardDraftModalProps) {
  const zh = useLocale().locale === "zh";
  if (!target) return null;
  return (
    <HistoryConfirmation
      title={zh ? "丢弃未完成的草稿？" : "Discard unfinished draft?"}
      confirmLabel={zh ? "丢弃草稿" : "Discard Draft"}
      tone="warn"
      onCancel={onCancel}
      onConfirm={() => onConfirm(target.id, target.version)}
    >
      {zh ? (
        <>
          这将删除《<strong className="text-fg-primary">{target.title}</strong>》的未完成草稿、代码、对话和测试记录。
          <strong className="text-fg-primary">已完成的练习和 FSRS 复习历史将保留。</strong>
        </>
      ) : (
        <>
          This removes the unfinished draft for{" "}
          <strong className="text-fg-primary">{target.title}</strong> along with its draft
          code, messages, and test runs. Completed sessions and{" "}
          <strong className="text-fg-primary">FSRS review history are untouched</strong>.
        </>
      )}
    </HistoryConfirmation>
  );
}

export interface DeleteEvidenceModalProps {
  targetId: string | null;
  onCancel: () => void;
  onConfirm: (sessionId?: string) => void;
}

export function DeleteEvidenceModal({ targetId, onCancel, onConfirm }: DeleteEvidenceModalProps) {
  const zh = useLocale().locale === "zh";
  if (!targetId) return null;
  const all = targetId === "__ALL__";
  return (
    <HistoryConfirmation
      title={all
        ? (zh ? "确认清空全部原始证据？" : "Delete all raw evidence?")
        : (zh ? "清理本次练习的原始证据？" : "Delete raw evidence for this session?")}
      confirmLabel={zh ? "清空证据（保留 FSRS）" : "Delete Evidence (Keep FSRS)"}
      tone="fail"
      onCancel={onCancel}
      onConfirm={() => onConfirm(all ? undefined : targetId)}
    >
      {zh ? (
        <>
          这将清空代码与回答草稿、测试输出、对话记录及缓存复盘，已保存的评分项将标记为待复核。你的
          <strong className="text-fg-primary"> FSRS 复习历史与间隔调度将被完整保留</strong>。
        </>
      ) : (
        <>
          This clears code and answer drafts, test results, messages and the cached
          debrief. Saved grades are marked unverifiable. Your{" "}
          <strong className="text-fg-primary">
            FSRS review history and scheduling intervals are preserved
          </strong>.
        </>
      )}
    </HistoryConfirmation>
  );
}
