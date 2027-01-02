"use client";

import React, { useState } from "react";
import { Trash2 } from "lucide-react";
import { DeleteEvidenceModal } from "@/components/history/HistoryConfirmModals";
import { apiPost } from "@/components/lib/api-client";
import { useLocale } from "@/components/lib/i18n";

export function DataMaintenancePanel({
  disabled,
  busy,
  setBusy,
  onCleared,
}: {
  disabled: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onCleared?: (message: string) => void;
}) {
  const { locale, t } = useLocale();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const handleDeleteAll = async () => {
    setBusy(true);
    setConfirmOpen(false);
    setError(null);
    setStatus(null);
    try {
      await apiPost("/api/evidence/delete", {
        olderThanDays: 0,
        deleteFsrsHistory: false,
      });
      const msg =
        locale === "zh"
          ? "已清空全部原始记录，FSRS 复习历史已保留。"
          : "Raw evidence cleared. FSRS review history preserved.";
      setStatus(msg);
      onCleared?.(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete evidence");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-border-subtle bg-surface p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-fg-primary">
            {t("settings.dataMaintenance")}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-fg-secondary">
            {t("settings.dataMaintenanceDesc")}
          </p>
        </div>
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => setConfirmOpen(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-fail/35 bg-fail/10 px-3 py-1.5 text-xs font-medium text-fail hover:bg-fail/20 disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {t("settings.deleteAllEvidence")}
        </button>
      </div>

      {status ? (
        <p role="status" className="text-xs text-pass">
          {status}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-fail">
          {error}
        </p>
      ) : null}

      <DeleteEvidenceModal
        targetId={confirmOpen ? "__ALL__" : null}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void handleDeleteAll()}
      />
    </section>
  );
}
