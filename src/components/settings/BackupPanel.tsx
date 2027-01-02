"use client";

import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { apiPost } from "@/components/lib/api-client";
import { clearWorkspacePlan } from "@/components/lib/daily-plan-queue";
import type { WorkspaceBackup } from "@/core/contracts/backup";
import { useLocale } from "@/components/lib/i18n";
import { dateLocale } from "@/components/lib/ui-types";

const button = "inline-flex items-center gap-2 rounded-md border border-border-strong bg-elevated px-3 py-2 text-xs hover:bg-hover disabled:opacity-50";

async function saveCurrentCopy() {
  const res = await fetch("/api/export", { cache: "no-store" });
  if (!res.ok) throw new Error("Could not back up this workspace. Restore cancelled.");
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = "bagu-before-restore-" + Date.now() + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export interface RestoreResult {
  sessions: number;
  reviews: number;
  takeaways?: number;
}

export function RestoreNotice({ result }: { result: RestoreResult }) {
  const { locale } = useLocale();
  const { sessions, reviews, takeaways = 0 } = result;
  const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
  return (
    <p role="status" className="text-sm text-pass">
      {locale === "zh"
        ? `已恢复 ${sessions} 次练习、${reviews} 条复习记录和 ${takeaways} 条笔记。重新连接前，助手保持离线。`
        : `Restored ${count(sessions, "session")}, ${count(reviews, "review")}, and ${count(takeaways, "takeaway")}. AI is offline until you reconnect.`}
    </p>
  );
}

export function BackupPanel({ disabled, onPreview, onRestoringChange, onRestore }: {
  disabled: boolean;
  onPreview: () => void;
  onRestoringChange: (pending: Promise<RestoreResult> | null) => void;
  onRestore: (result: RestoreResult) => void;
}) {
  const { locale } = useLocale();
  const file = useRef<HTMLInputElement>(null);
  const [backup, setBackup] = useState<WorkspaceBackup | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function preview(input: File) {
    setBusy(true);
    onPreview();
    setError("");
    setBackup(null);
    try {
      const data = JSON.parse(await input.text());
      if (data?.format !== "bagu-workspace" || data.version !== 1 || !data.checksum ||
          !Array.isArray(data.sessions) || !Array.isArray(data.fsrsReviewLogs) ||
          !Array.isArray(data.messages) || !Array.isArray(data.cards) ||
          typeof data.exportedAt !== "string") throw new Error();
      setBackup(data);
    } catch {
      setError("Select a complete Bagu JSON backup. Older partial exports cannot restore a workspace.");
    } finally {
      setBusy(false);
    }
  }

  async function restore() {
    if (!backup || busy || disabled) return;
    const operation = saveCurrentCopy().then(async () => {
      const result = await apiPost<RestoreResult>("/api/import", { backup, replace: true });
      clearWorkspacePlan();
      return result;
    });
    onRestoringChange(operation);
    setBusy(true);
    setError("");
    try {
      const result = await operation;
      setBackup(null);
      onRestore(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Restore failed.");
    } finally {
      onRestoringChange(null);
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl border border-border-subtle bg-surface p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Backup &amp; restore</h2>
        <div className="flex gap-2">
          <a href="/api/export" download className={button}>
            <Download size={14} /> Export all records
          </a>
          <button type="button" className={button} disabled={busy} onClick={() => file.current?.click()}>
            <Upload size={14} /> Import JSON
          </button>
          <input hidden ref={file} type="file" accept=".json,application/json" onChange={e => {
            const selected = e.target.files?.[0];
            e.target.value = "";
            if (selected) void preview(selected);
          }} />
        </div>
      </div>
      <p className="text-xs leading-relaxed text-fg-secondary">
        One unencrypted JSON file includes your code, drafts, answers, test runs, conversations,
        grades, review schedule, weaknesses, personal takeaways, settings and problem snapshots. Keep it private.
      </p>
      {backup && (
        <div className="space-y-3 rounded-lg border border-warn/40 p-4 text-xs">
          <p>{new Date(backup.exportedAt).toLocaleString(dateLocale(locale))} · {backup.cards.length} cards · {backup.sessions.length} sessions · {backup.messages.length} messages · {backup.fsrsReviewLogs.length} reviews · {backup.takeaways?.length ?? 0} takeaways</p>
          <p className="text-warn leading-relaxed">
            Restore replaces all local records and settings. Close other practice tabs first.
            A copy of the current workspace will download before replacement.
            Only import trusted files because they may contain runnable Python. AI will be switched off.
          </p>
          <div className="flex gap-2">
            <button type="button" disabled={busy} className={button} onClick={() => setBackup(null)}>Cancel</button>
            <button type="button" disabled={busy || disabled} className={button + " text-warn"} onClick={restore}>
              {busy ? "Restoring…" : "Back up & replace workspace"}
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-fail">{error}</p>}
    </section>
  );
}
