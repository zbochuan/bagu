"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { apiPost } from "@/components/lib/api-client";
import { clearWorkspacePlan } from "@/components/lib/daily-plan-queue";
import type { WorkspaceBackup } from "@/core/contracts/backup";
import { useLocale } from "@/components/lib/i18n";
import { dateLocale } from "@/components/lib/ui-types";

const button = "inline-flex items-center gap-2 rounded-md border border-border-strong bg-elevated px-3 py-2 text-xs hover:bg-hover disabled:opacity-50";

async function downloadCurrentCopy(signal: AbortSignal) {
  const res = await fetch("/api/export", { cache: "no-store", signal });
  if (!res.ok || !res.headers.get("content-type")?.includes("application/json")) throw new Error();
  const copy = await res.blob();
  signal.throwIfAborted();
  if (!copy.size) throw new Error();
  const url = URL.createObjectURL(copy);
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

function count(n: number, noun: string) {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

export function RestoreNotice({ result }: { result: RestoreResult }) {
  const { locale } = useLocale();
  const { sessions, reviews, takeaways = 0 } = result;
  return (
    <p role="status" className="text-sm text-pass">
      {locale === "zh"
        ? `已恢复 ${sessions} 次练习、${reviews} 条复习记录和 ${takeaways} 条笔记。重新连接前，助手保持离线。`
        : `Restored ${count(sessions, "session")}, ${count(reviews, "review")}, and ${count(takeaways, "takeaway")}. AI is offline until you reconnect.`}
    </p>
  );
}

export type CopyStep = "idle" | "downloading" | "requested" | "confirmed";

export function BackupPanel({ disabled, copy, setCopy, onPreview, onRestoringChange, onRestore }: {
  disabled: boolean;
  copy: CopyStep;
  setCopy: (next: CopyStep) => void;
  onPreview: () => void;
  onRestoringChange: (pending: Promise<RestoreResult> | null) => void;
  onRestore: (result: RestoreResult) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const file = useRef<HTMLInputElement>(null);
  const download = useRef<AbortController | null>(null);
  const [backup, setBackup] = useState<WorkspaceBackup | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const downloading = copy === "downloading";
  const locked = busy || downloading || disabled;

  useEffect(() => () => download.current?.abort(), []);

  function cancel() {
    download.current?.abort();
    download.current = null;
    setBackup(null);
    setCopy("idle");
    setError("");
  }

  async function preview(input: File) {
    if (locked) return;
    cancel();
    setBusy(true);
    onPreview();
    try {
      const data = JSON.parse(await input.text());
      if (data?.format !== "bagu-workspace" || data.version !== 1 || !data.checksum ||
          !Array.isArray(data.sessions) || !Array.isArray(data.fsrsReviewLogs) ||
          !Array.isArray(data.messages) || !Array.isArray(data.cards) ||
          typeof data.exportedAt !== "string") throw new Error();
      setBackup(data);
    } catch {
      setError(zh ? "请选择完整的 Bagu JSON 备份。旧版部分导出无法恢复工作区。" :
        "Select a complete Bagu JSON backup. Older partial exports cannot restore a workspace.");
    } finally {
      setBusy(false);
    }
  }

  async function requestCopy() {
    if (!backup || locked || download.current) return;
    const controller = new AbortController();
    download.current = controller;
    setCopy("downloading");
    setError("");
    try {
      await downloadCurrentCopy(controller.signal);
      // The browser cannot tell us whether the user saved the file.
      if (!controller.signal.aborted) setCopy("requested");
    } catch {
      if (controller.signal.aborted) return;
      setCopy("idle");
      setError(zh ? "无法下载当前工作区备份，请重试。" : "Could not download the current backup. Please retry.");
    } finally {
      if (download.current === controller) download.current = null;
    }
  }

  async function restore() {
    if (!backup || locked || copy !== "confirmed") return;
    setCopy("idle");
    const operation = apiPost<RestoreResult>("/api/import", { backup, replace: true }).then(result => {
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
          <button type="button" className={button} disabled={locked} onClick={() => file.current?.click()}>
            <Upload size={14} /> Import JSON
          </button>
          <input hidden ref={file} type="file" disabled={locked} accept=".json,application/json" onChange={e => {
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
          <p>{[
            new Date(backup.exportedAt).toLocaleString(dateLocale(locale)),
            count(backup.cards.length, "card"),
            count(backup.sessions.length, "session"),
            count(backup.messages.length, "message"),
            count(backup.fsrsReviewLogs.length, "review"),
            count(backup.takeaways?.length ?? 0, "takeaway"),
          ].join(" · ")}</p>
          <p className="text-warn leading-relaxed">
            {zh ? "恢复会替换所有本地记录和设置，并关闭 AI 助手。请先关闭其他练习标签页。备份可能含有可运行的 Python 代码，请仅导入可信文件。" :
              "Restore replaces all local records and settings. Close other practice tabs first. Only import trusted files because they may contain runnable Python. AI will be switched off."}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={locked} className={button} onClick={requestCopy}>
              <Download size={14} />
              {downloading ? (zh ? "正在准备备份…" : "Preparing backup…") :
                zh ? "下载当前工作区备份" : "Download current backup"}
            </button>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" disabled={locked || copy === "idle"} checked={copy === "confirmed"}
                onChange={e => setCopy(e.target.checked ? "confirmed" : "requested")} />
              {zh ? "我已确认当前工作区备份已保存" : "I verified that the current backup was saved"}
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} className={button} onClick={cancel}>{zh ? "取消" : "Cancel"}</button>
            <button type="button" disabled={locked || copy !== "confirmed"} className={button + " text-warn"} onClick={restore}>
              {busy ? (zh ? "正在恢复…" : "Restoring…") : zh ? "替换工作区" : "Replace workspace"}
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-fail">{error}</p>}
    </section>
  );
}
