"use client";
// @see doc/subsystems/web-arenas.md

import { useEffect, useRef } from "react";
import { useLocale } from "../lib/i18n";

export type HistoryActionFailure = {
  action: "discard" | "evidence" | "weakness" | "practice" | "takeaway";
  cause: unknown;
};

const guidance = {
  discard: {
    en: "Could not discard the draft. To retry, choose Discard Draft on the session and confirm again.",
    zh: "丢弃草稿失败。如需重试，请在对应练习中选择“丢弃草稿”并再次确认。",
  },
  evidence: {
    en: "Could not delete evidence. To retry, choose Evidence on the session and confirm again.",
    zh: "清理记录失败。如需重试，请在对应练习中选择“清理记录”并再次确认。",
  },
  weakness: {
    en: "Could not update the weakness. Check its current status and choose the action again.",
    zh: "更新薄弱项失败。请检查该项的最新状态，再重新选择操作。",
  },
  practice: {
    en: "Could not open the targeted check. Select practice again on the same weakness.",
    zh: "无法打开专项练习。请在对应薄弱项上重新选择练习。",
  },
  takeaway: {
    en: "Could not delete the takeaway. To retry, choose Delete takeaway in Cram Mode.",
    zh: "删除避坑笔记失败。如需重试，请在考前冲刺中再次选择删除笔记。",
  },
};

export function HistoryActionError({ failure, onRefresh, loading }: {
  failure: HistoryActionFailure;
  onRefresh: () => void;
  loading: boolean;
}) {
  const { locale } = useLocale();
  const alert = useRef<HTMLDivElement>(null);
  useEffect(() => {
    alert.current?.scrollIntoView({ block: "nearest" });
  }, [failure]);
  return (
    <div ref={alert} role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-fail/35 bg-fail/10 px-4 py-2 text-xs">
      <div className="min-w-0 flex-1">
        <p className="text-fail">{guidance[failure.action][locale]}</p>
        {failure.cause instanceof Error && <p className="break-words text-fg-secondary">{failure.cause.message}</p>}
      </div>
      <button className="action" type="button" disabled={loading} onClick={onRefresh}>
        {locale === "zh" ? "刷新历史记录" : "Refresh history"}
      </button>
    </div>
  );
}
