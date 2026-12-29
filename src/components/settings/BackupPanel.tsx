"use client";

import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { apiPost } from "@/components/lib/api-client";
import type { WorkspaceBackup } from "@/core/contracts/backup";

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

export function BackupPanel({ onRestore }: { onRestore: () => Promise<void> }) {
  const file = useRef<HTMLInputElement>(null);
  const [backup, setBackup] = useState<WorkspaceBackup | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function preview(input: File) {
    setBusy(true);
    setMessage("");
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
    if (!backup) return;
    setBusy(true);
    setError("");
    try {
      await saveCurrentCopy();
      const result = await apiPost<{ sessions: number; reviews: number; takeaways?: number }>("/api/import", {
        backup, replace: true,
      });
      setBackup(null);
      setMessage(
        `Restored ${result.sessions} sessions, ${result.reviews} reviews, and ${result.takeaways ?? 0} takeaways. AI is offline until you reconnect.`,
      );
      await onRestore();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Restore failed.");
    } finally {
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
          <p>{new Date(backup.exportedAt).toLocaleString()} · {backup.cards.length} cards · {backup.sessions.length} sessions · {backup.messages.length} messages · {backup.fsrsReviewLogs.length} reviews · {backup.takeaways?.length ?? 0} takeaways</p>
          <p className="text-warn leading-relaxed">
            Restore replaces all local records and settings. Close other practice tabs first.
            A copy of the current workspace will download before replacement.
            Only import trusted files because they may contain runnable Python. AI will be switched off.
          </p>
          <div className="flex gap-2">
            <button type="button" disabled={busy} className={button} onClick={() => setBackup(null)}>Cancel</button>
            <button type="button" disabled={busy} className={button + " text-warn"} onClick={restore}>
              {busy ? "Restoring…" : "Back up & replace workspace"}
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-fail">{error}</p>}
      {message && <p role="status" className="text-xs text-pass">{message}</p>}
    </section>
  );
}
