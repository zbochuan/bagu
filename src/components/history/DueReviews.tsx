"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { apiGet, apiPost } from "../lib/api-client";
import { useLocale } from "../lib/i18n";
import { rememberOrigin } from "../lib/practice-origin";
import { useLaunchScope } from "../lib/useLaunchScope";
import {
  cardTypeRoute,
  formatCardTypeLabel,
  formatRelativeDue,
  type CommandCenterData,
  type DueQueueEntry,
} from "../lib/ui-types";

export function DueReviews({ revision }: { revision: number }) {
  const zh = useLocale().locale === "zh";
  const router = useRouter();
  const beginLaunch = useLaunchScope();
  const [queue, setQueue] = useState<DueQueueEntry[]>();
  const [error, setError] = useState<"load" | "start" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState("");
  const [all, setAll] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    // Keep existing tasks available, but do not claim the queue is still empty after enrollment.
    setQueue(current => current?.length ? current : undefined);
    apiGet<CommandCenterData>("/api/command-center", controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setQueue(data.dueQueue);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("load");
      });
    return () => controller.abort();
  }, [attempt, revision]);

  async function practice({ card, reviewItem }: DueQueueEntry) {
    if (busy) return;
    const isCurrent = beginLaunch();
    setBusy(reviewItem.id);
    setError(null);
    try {
      const { session } = await apiPost<{ session: { id: string } }>("/api/sessions", {
        cardId: card.id,
        reviewItemId: reviewItem.id,
        mode: "practice",
        reuseDraft: true,
      });
      if (!isCurrent()) return;
      rememberOrigin(session.id, "/review");
      router.push(cardTypeRoute(card.type, session.id));
    } catch {
      if (!isCurrent()) return;
      setBusy("");
      setError("start");
    }
  }
  return (
    <section id="due" className="due-reviews">
      <h2>
        {zh ? "待复习" : "Due for review"} <span>{queue?.length}</span>
      </h2>
      {error && (
        <p role="alert" className="text-fail">
          {error === "load"
            ? zh
              ? "复习列表加载失败"
              : "Could not load reviews."
            : zh
              ? "无法打开练习，请重试。"
              : "Could not start this review. Try again."}{" "}
          {error === "load" && (
            <button className="action" onClick={() => setAttempt((a) => a + 1)}>
              {zh ? "重试" : "Retry"}
            </button>
          )}
        </p>
      )}
      {!queue && !error && <p role="status">{zh ? "加载中…" : "Loading reviews…"}</p>}
      {queue?.length === 0 && (
        <div className="empty-reviews">
          <p>{zh ? "目前没有到期的复习。" : "You’re caught up on reviews."}</p>
          <Link className="action primary" href="/">
            {zh ? "今日计划" : "Today’s plan"}
          </Link>
          <Link className="action" href="/library">
            {zh ? "浏览题库" : "Browse library"}
          </Link>
        </div>
      )}
      {(all ? queue : queue?.slice(0, 4))?.map((entry, i) => (
        <div key={entry.reviewItem.id} className="plan-row">
          <div className="flex-1 min-w-0">
            <strong>{entry.card.title}</strong>
            <small>
              {formatCardTypeLabel(entry.card.type)}
              {entry.reviewItem.targetType === "skill_task" && " · " + entry.reviewItem.prompt}
            </small>
          </div>
          <span className="text-fg-secondary text-[13px]">{formatRelativeDue(entry.fsrsState.due)}</span>
          <button
            disabled={!!busy}
            className={i ? "action" : "action primary"}
            onClick={() => practice(entry)}
          >
            <Play size={14} />
            {busy === entry.reviewItem.id ? "…" : zh ? "复习" : "Review"}
          </button>
        </div>
      ))}
      {queue && queue.length > 4 && (
        <button className="mt-3 text-accent-hover" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? (zh ? "收起" : "Show less") : zh ? "显示全部" : "Show all reviews"}
        </button>
      )}
    </section>
  );
}
