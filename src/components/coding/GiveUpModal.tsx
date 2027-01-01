"use client";

import { useEffect, useId, useRef } from "react";
import { useLocale } from "@/components/lib/i18n";

export function GiveUpModal({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useLocale();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onCancel={onCancel}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="m-auto w-full max-w-sm rounded-xl border border-border-strong bg-surface p-5 backdrop:bg-black/70"
    >
      <div className="space-y-4">
        <h3 id={titleId} className="text-sm font-semibold text-fg-primary">
          {t("arena.giveUpTitle")}
        </h3>
        <p id={descriptionId} className="text-xs text-fg-secondary leading-relaxed">
          {t("arena.giveUpBody")}
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-border-strong bg-elevated px-3 py-1.5 text-xs text-fg-secondary hover:text-fg-primary"
          >
            {t("arena.keepTrying")}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-md bg-warn px-3 py-1.5 text-xs font-semibold text-canvas hover:bg-warn/90"
          >
            {t("arena.giveUpConfirm")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
