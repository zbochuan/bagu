"use client";
// @see doc/subsystems/web-arenas.md

import { useId, useLayoutEffect, useRef, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { useLocale } from "@/components/lib/i18n";

type Preview = { note: string } | { cardTitle: string; position: number };

export function DeleteTakeawayButton({ id, preview, deletingId, onDelete }: {
  id: string;
  preview: Preview;
  deletingId: string | null;
  onDelete: (id: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const zh = useLocale().locale === "zh";
  const label = zh ? "删除笔记" : "Delete takeaway";
  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={deletingId !== null}
        onClick={() => setOpen(true)}
        className="shrink-0 rounded p-1 text-fg-muted hover:text-fail disabled:opacity-50"
      >
        {deletingId === id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
      </button>
      {open && (
        <DeleteTakeawayDialog
          preview={preview}
          onCancel={() => setOpen(false)}
          onConfirm={() => {
            setOpen(false);
            void onDelete(id);
          }}
        />
      )}
    </>
  );
}

function DeleteTakeawayDialog({ preview, onCancel, onConfirm }: {
  preview: Preview;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const zh = useLocale().locale === "zh";
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={onCancel}
      className="m-auto w-full max-w-sm rounded-xl border border-border-strong bg-surface p-5 space-y-4 backdrop:bg-black/70"
    >
      <h3 id={titleId} className="text-sm font-semibold text-fg-primary">
        {zh ? "删除这条笔记？" : "Delete this takeaway?"}
      </h3>
      <p id={descriptionId} className="text-xs text-fg-secondary leading-relaxed wrap-anywhere">
        {"note" in preview ? preview.note : zh
          ? `第 ${preview.position} 条笔记（已遮挡） · ${preview.cardTitle}`
          : `Hidden note ${preview.position} · ${preview.cardTitle}`}
        <span className="block mt-2">{zh ? "删除后无法恢复。" : "This cannot be undone."}</span>
      </p>
      <div className="flex justify-end gap-2">
        <button type="button" autoFocus className="action" onClick={onCancel}>
          {zh ? "取消" : "Cancel"}
        </button>
        <button type="button" className="action text-fail" onClick={onConfirm}>
          {zh ? "删除笔记" : "Delete takeaway"}
        </button>
      </div>
    </dialog>
  );
}
