"use client";

import { rememberOrigin } from "../lib/practice-origin";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { StarterCardPanel } from "./StarterCardPanel";
import { apiGet, apiPost } from "@/components/lib/api-client";
import { cardTypeRoute, type CommandCenterData } from "@/components/lib/ui-types";
import { useLocale } from "@/components/lib/i18n";
import { usePrivacyPolicy } from "@/components/layout/AppShell";
import {
  readActivePlanState,
  readDeferred,
  saveDeferred,
  readSavedPlanBudget,
  saveActivePlanSession,
  savePlanBudget,
} from "@/components/lib/daily-plan-queue";
import type { DailyPlanTask } from "@/core/scheduling";
import type { CardRecord, SessionMode } from "@/core/contracts";
import { DailyPlanCard } from "./DailyPlanCard";
import { PracticeHistory } from "./PracticeHistory";

function getPlan(minutes: number, ids: string[], signal?: AbortSignal) {
  const params = new URLSearchParams({ budgetMinutes: String(minutes), exclude: ids.join(",") });
  return apiGet<CommandCenterData>("/api/command-center?" + params, signal);
}

export function CommandCenterView() {
  const router = useRouter();
  const { setPrivacyPolicy } = usePrivacyPolicy();
  const { locale, t } = useLocale();
  const zh = locale === "zh";
  const [data, setData] = useState<CommandCenterData>();
  const [options, setOptions] = useState<{ budget: number; deferred: string[] }>();
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [finished, setFinished] = useState(false);
  const [failed, setFailed] = useState(false);

  const launching = useRef(false);

  useEffect(() => {
    let day = new Date().toDateString();
    function restore() {
      day = new Date().toDateString();
      setFinished(readActivePlanState()?.completedDay === day);
      setOptions({ budget: readSavedPlanBudget(), deferred: readDeferred() });
    }
    restore();
    const checkDay = () => {
      if (day !== new Date().toDateString()) restore();
    };
    const timer = setInterval(checkDay, 15000);
    window.addEventListener("focus", checkDay);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", checkDay);
    };
  }, []);

  useEffect(() => {
    if (!options) return;
    const controller = new AbortController();
    setBusy(true);
    setFailed(false);
    getPlan(options.budget, options.deferred, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setPrivacyPolicy(result.privacyPolicy);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [options, setPrivacyPolicy]);

  if (failed && options)
    return (
      <div role="alert" className="desk">
        Could not load your plan.{" "}
        <button className="action" onClick={() => setOptions({ ...options })}>
          Retry
        </button>
      </div>
    );
  if (!options || !data)
    return (
      <div role="status" className="desk">
        Loading…
      </div>
    );
  const { activeSession: active, dailyPlan: plan, starterCard, stats } = data;
  const starter =
    !finished &&
    !active &&
    !data.dueQueue.length &&
    !stats.totalCompletedSessions &&
    starterCard &&
    !options.deferred.includes(starterCard.id)
      ? starterCard
      : null;
  const featured = active?.card ?? starter;
  const prioritizeDue = !featured && !finished && !plan.tasks.length && !options.deferred.length;

  async function launch(
    card: CardRecord,
    mode: SessionMode,
    task?: DailyPlanTask,
    fresh = false,
    reviewItemId = task?.reviewItemId,
  ) {
    if (launching.current || busy) return;
    launching.current = true;
    setBusy(true);
    setNotice("");
    try {
      const { session } = await apiPost<{ session: { id: string } }>("/api/sessions", {
        cardId: card.id,
        mode,
        reviewItemId,
        reuseDraft: !fresh,
      });
      if (task) saveActivePlanSession(plan.tasks, task.id, session.id);
      rememberOrigin(session.id,"/");
      router.push(cardTypeRoute(card.type, session.id));
    } catch {
      launching.current = false;
      setBusy(false);
      setNotice(zh ? "无法打开练习，请重试。" : "Could not open this exercise. Please retry.");
    }
  }

  function defer(deferred: string[]) {
    setNotice(saveDeferred(deferred) ? "" : "Storage unavailable. Changes apply only to this visit.");
    setOptions({ budget: plan.budgetMinutes, deferred });
  }

  async function swap(task: DailyPlanTask) {
    const available = plan.budgetMinutes - plan.totalEstimatedMinutes + task.estimatedMinutes;
    setBusy(true);
    setNotice("");
    try {
      const candidates = await getPlan(available, [...options!.deferred, ...plan.tasks.map((t) => t.id)]);
      const replacement = candidates.dailyPlan.tasks.find((t) => t.estimatedMinutes <= available);
      if (!replacement) {
        setNotice(zh ? "剩余时间内没有其他合适的练习。" : "No other exercise fits the remaining time.");
        return;
      }
      setData((current) =>
        current?.dailyPlan !== plan
          ? current
          : {
              ...current,
              dailyPlan: {
                ...plan,
                tasks: plan.tasks.map((t) => (t.id === task.id ? replacement : t)),
                totalEstimatedMinutes:
                  plan.totalEstimatedMinutes - task.estimatedMinutes + replacement.estimatedMinutes,
              },
            },
      );
    } catch {
      setNotice("Could not swap. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="desk today">
      <header className="desk-heading">
        <h1>{t("nav.today")}</h1>
        <time>
          {new Date().toLocaleDateString(zh ? "zh-CN" : "en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </time>
      </header>
      <div className="study-layout">
        <div className="min-w-0">
          {featured && (
            <StarterCardPanel
              featured={featured}
              active={active}
              busy={busy}
              onStart={(mode) => launch(featured, mode)}
            />
          )}
          {notice && (
            <p role="status" className="mb-4 text-warn">
              {notice}
            </p>
          )}
          {!stats.totalCards ? <section className="plan"><h2>{zh?"尚未同步题库":"No exercises synced"}</h2>
            <Link className="action primary" href="/library">{zh?"去题库同步":"Open Library to sync"}</Link></section> : finished ? (
            <section className="plan">
              <h2>{zh ? "今日计划已完成" : "Daily plan complete"}</h2>
              <button className="action" onClick={() => setFinished(false)}>
                {zh ? "再练一组" : "Build another plan"}
              </button>
              <Link className="action" href="/library">
                {zh ? "浏览题库" : "Browse library"}
              </Link>
            </section>
          ) : (
            <DailyPlanCard
              plan={plan}
              secondary={!!featured}
              deferred={options.deferred.length}
              busy={busy}
              onBudget={(budget) => {
                savePlanBudget(budget);
                setNotice("");
                setOptions({ ...options, budget });
              }}
              onSwap={swap}
              onDefer={(task) => defer([...options.deferred, task.id])}
              onReset={() => defer([])}
              onPlan={task=>launch(task.card,"practice",task)}
              onStart={(task, fresh) => launch(task.card, "practice", undefined, fresh, task.reviewItemId)}
            />
          )}
          {data.dueQueue.length > 0 && (
            <details open={prioritizeDue} className="mt-8">
              <summary>
                {t("cc.dueQueue")} ({data.dueQueue.length})
              </summary>
              {data.dueQueue.map(({ card, reviewItem }, index) => (
                <div key={reviewItem.id} className="plan-row">
                  <span className="flex-1">
                    {card.title}
                    {reviewItem.targetType === "skill_task" && <small>{reviewItem.prompt}</small>}
                  </span>
                  <button
                    disabled={busy}
                    className={prioritizeDue && index === 0 ? "bg-accent action primary" : "action"}
                    onClick={() => launch(card, "practice", undefined, false, reviewItem.id)}
                  >
                    {zh ? "开始" : "Start"}
                  </button>
                  <button
                    disabled={busy}
                    className="action"
                    onClick={() => launch(card, "learning", undefined, false, reviewItem.id)}
                  >
                    Learn
                  </button>
                </div>
              ))}
            </details>
          )}
          {(data.weaknesses.length > 0 || data.recentSessions.length > 0) && (
            <details className="mt-6">
              <summary className="mb-4">{zh ? "薄弱项与练习记录" : "Weaknesses and recent sessions"}</summary>
              <PracticeHistory data={data} />
            </details>
          )}
        </div>
        <Progress data={data} />
      </div>
    </div>
  );
}

function Progress({ data }: { data: CommandCenterData }) {
  const zh = useLocale().locale === "zh";
  const now = new Date();
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(now);
    day.setDate(now.getDate() - 6 + i);
    const sessions = data.activity.filter((a) => new Date(a.endedAt).toDateString() === day.toDateString());
    return { day, count: sessions.length, seconds: sessions.reduce((sum, s) => sum + s.elapsedSeconds, 0) };
  });
  const count = days.reduce((sum, d) => sum + d.count, 0);
  const max = Math.max(1, ...days.map((d) => d.seconds));
  return (
    <aside className="progress-panel">
      <h2>{zh ? "近七天" : "Last 7 days"}</h2>
      <p className="mt-2">
        {count} {zh ? "次练习" : count === 1 ? "session" : "sessions"} ·{" "}
        {Math.round(days.reduce((sum, d) => sum + d.seconds, 0) / 60)} min
      </p>
      <div className="week">
        {days.map(({ day, count, seconds }) => (
          <div
            key={day.toDateString()}
            title={
              day.toLocaleDateString() + " · " + count + " sessions · " + Math.round(seconds / 60) + " min"
            }
          >
            <div>
              <i style={{ height: count ? Math.max(6, (seconds / max) * 100) + "%" : 0 }} />
            </div>
            {day.toLocaleDateString(zh ? "zh-CN" : "en-US", { weekday: "narrow" })}
          </div>
        ))}
      </div>
      <h2>{zh ? "学习进度" : "Your tracks"}</h2>
      {data.tracks.map((track) => (
        <Link key={track.tab} href={"/library?tab=" + track.tab}>
          <span className="flex justify-between gap-2">
            <strong>{track.label}</strong>
            {track.passed}/{track.total}
          </span>
          <progress value={track.passed} max={track.total || 1} aria-label={track.label + " passed"} />
        </Link>
      ))}
      <Link href="/review">
        {data.stats.dueCount} {zh ? "项待复习" : "reviews due"} · {data.stats.activeWeaknesses}{" "}
        {zh ? "项薄弱点" : "weak spots"}
      </Link>
    </aside>
  );
}
