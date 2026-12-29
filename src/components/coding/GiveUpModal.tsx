"use client";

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
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm rounded-xl border border-border-strong bg-surface p-5 space-y-4">
        <h3 className="text-sm font-semibold text-fg-primary">
          {t("arena.giveUpTitle")}
        </h3>
        <p className="text-xs text-fg-secondary leading-relaxed">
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
    </div>
  );
}
