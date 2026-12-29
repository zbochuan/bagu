"use client";

import React, { useState } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import { apiPost } from "@/components/lib/api-client";
import { useLocale } from "@/components/lib/i18n";

export function DataMaintenancePanel({
  onCleared,
}: {
  onCleared?: (message: string) => void;
}) {
  const { locale, t } = useLocale();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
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
          disabled={busy}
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

      {confirmOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-border-strong bg-surface p-5 space-y-4">
            <div className="flex items-center gap-2 text-fail">
              <AlertTriangle className="h-4 w-4" />
              <h3 className="text-sm font-semibold">
                {locale === "zh" ? "确认清空全部原始证据？" : "Delete all raw evidence?"}
              </h3>
            </div>
            <p className="text-xs text-fg-secondary leading-relaxed">
              {locale === "zh" ? (
                <>
                  这将清空代码与回答草稿、测试输出、对话记录及缓存复盘，已保存的评分项将标记为待复核。你的
                  <strong className="text-fg-primary"> FSRS 复习历史与间隔调度将被完整保留</strong>。
                </>
              ) : (
                <>
                  This clears code and answer drafts, test results, messages and the cached debrief.
                  Saved grades are marked unverifiable. Your{" "}
                  <strong className="text-fg-primary">
                    FSRS review history and scheduling intervals are preserved
                  </strong>
                  .
                </>
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-md border border-border-strong bg-elevated px-3 py-1.5 text-xs text-fg-secondary hover:text-fg-primary"
              >
                {locale === "zh" ? "取消" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteAll()}
                className="rounded-md bg-fail px-3 py-1.5 text-xs font-semibold text-white hover:bg-fail/90"
              >
                {locale === "zh" ? "清空证据（保留 FSRS）" : "Delete Evidence (Keep FSRS)"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
