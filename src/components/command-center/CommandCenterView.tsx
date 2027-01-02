"use client";

import { rememberOrigin } from "../lib/practice-origin";
import { useLaunchScope } from "../lib/useLaunchScope";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { StarterCardPanel } from "./StarterCardPanel";
import { apiGet, apiPost } from "@/components/lib/api-client";
import { cardTypeRoute, type CommandCenterData } from "@/components/lib/ui-types";
import { useLocale } from "@/components/lib/i18n";
import { usePrivacyPolicy } from "@/components/layout/AppShell";
import {
  clearPlan,
  fitResumedPlan,
  readActivePlanState,
  readDeferred,
  resumePlanStepIds,
  saveDeferred,
  readSavedPlanBudget,
  saveActivePlanSession,
  savePlanBudget,
  updateRemainingPlan,
  type ActivePlanQueueState,
} from "@/components/lib/daily-plan-queue";
import type { DailyPlanTask } from "@/core/scheduling";
import type { CardRecord, SessionMode } from "@/core/contracts";
import { DailyPlanCard } from "./DailyPlanCard";
import { PracticeHistory } from "./PracticeHistory";

function getPlan(minutes: number, ids: string[], signal?: AbortSignal, queue?: ActivePlanQueueState | null) {
  const params = new URLSearchParams({ budgetMinutes: String(minutes), exclude: ids.join(",") });
  if (queue) resumePlanStepIds(queue).forEach(id => params.append("resume", id));
  if (queue?.activeSessionId) params.set("resumeSession", queue.activeSessionId);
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
  const [queue, setQueue] = useState<ActivePlanQueueState | null>(null);
  const [failed, setFailed] = useState(false);

  const launching = useRef(false);
  const beginLaunch = useLaunchScope();
  const swapping = useRef<AbortController | null>(null);

  useEffect(() => {
    let day = new Date().toDateString();
    function restore() {
      day = new Date().toDateString();
      setNotice("");
      setOptions({ budget: readSavedPlanBudget(), deferred: readDeferred() });
    }
    restore();
    const checkDay = () => {
      if (day !== new Date().toDateString()) restore();
    };
    const timer = setInterval(checkDay, 15000);
    window.addEventListener("focus", checkDay);
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key.startsWith("bagu.daily_plan.")) restore();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", checkDay);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    if (!options) return;
    const controller = new AbortController();
    setBusy(true);
    setFailed(false);
    const saved = readActivePlanState();
    getPlan(options.budget, options.deferred, controller.signal, saved)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (saved && !saved.completedDay) {
          const eligible = result.dailyPlan.tasks.length;
          result.dailyPlan = fitResumedPlan(result.dailyPlan, saved);
          const tasks = result.dailyPlan.tasks;
          updateRemainingPlan(tasks);
          const expected = resumePlanStepIds(saved).filter(id => !options.deferred.includes(id));
          if (tasks.length < eligible) {
            setNotice("over-budget");
          } else if (tasks.length < expected.length) {
            setNotice("unavailable");
          }
          if (!tasks.length && !readActivePlanState()) {
            setOptions({ ...options });
            return;
          }
        }
        setQueue(readActivePlanState());
        setData(result);
        setPrivacyPolicy(result.privacyPolicy);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => {
      controller.abort();
      swapping.current?.abort();
    };
  }, [options, setPrivacyPolicy]);

  if (failed && options)
    return (
      <div role="alert" className="desk">
        {zh ? "无法加载计划。" : "Could not load your plan."}{" "}
        <button className="action" onClick={() => setOptions({ ...options })}>
          {zh ? "重试" : "Retry"}
        </button>
      </div>
    );
  if (!options || !data)
    return (
      <div role="status" className="desk">
        {zh ? "正在加载…" : "Loading…"}
      </div>
    );
  const { activeSession: active, dailyPlan: plan, starterCard, stats } = data;
  const finished = !!queue?.completedDay;
  const first = finished ? undefined : plan.tasks[0];
  const completed = queue?.completed ?? [];
  const completedMinutes = completed.reduce((sum, task) => sum + task.estimatedMinutes, 0);
  const starter =
    !finished &&
    !active &&
    !data.dueQueue.length &&
    !stats.totalCompletedSessions &&
    starterCard &&
    !options.deferred.includes(starterCard.id)
      ? starterCard
      : null;
  const prioritizeDue = !active && !finished && !first && !options.deferred.length;

  async function launch(
    card: CardRecord,
    mode: SessionMode,
    task?: DailyPlanTask,
    fresh = false,
    reviewItemId = task?.reviewItemId,
  ) {
    if (launching.current || busy) return;
    const isCurrent = beginLaunch();
    launching.current = true;
    setBusy(true);
    setNotice("");
    try {
      if (task?.draftId && task.draftId === queue?.activeSessionId && task.id === queue.activeStepId) {
        rememberOrigin(task.draftId, "/");
        router.push(cardTypeRoute(card.type, task.draftId));
        return;
      }
      const { session } = await apiPost<{ session: { id: string } }>("/api/sessions", {
        cardId: card.id,
        mode,
        reviewItemId,
        reuseDraft: !fresh,
        // Single can resume matching work without taking over the plan's draft.
        excludedDraftId: !task && queue?.activeSessionId ? queue.activeSessionId : undefined,
      });
      if (!isCurrent()) return;
      if (task) saveActivePlanSession(plan.tasks, task.id, session.id);
      rememberOrigin(session.id, "/");
      router.push(cardTypeRoute(card.type, session.id));
    } catch {
      if (!isCurrent()) return;
      launching.current = false;
      setBusy(false);
      setNotice(zh ? "无法打开练习，请重试。" : "Could not open this exercise. Please retry.");
    }
  }

  function rebuild(budget: number) {
    clearPlan();
    savePlanBudget(budget);
    setNotice("");
    setOptions({ budget, deferred: options!.deferred });
  }

  function defer(deferred: string[]) {
    if (!deferred.length && !completed.length) clearPlan();
    setNotice(saveDeferred(deferred) ? "" : zh ? "存储不可用，更改仅本次有效。" : "Storage unavailable. Changes apply only to this visit.");
    setOptions({ budget: plan.budgetMinutes, deferred });
  }

  async function swap(task: DailyPlanTask) {
    const available = plan.budgetMinutes - completedMinutes - plan.totalEstimatedMinutes + task.estimatedMinutes;
    const controller = new AbortController();
    swapping.current = controller;
    setBusy(true);
    setNotice("");
    try {
      const ids = [...options!.deferred, ...completed.map(t => t.id), ...plan.tasks.map(t => t.id)];
      const candidates = await getPlan(available, ids, controller.signal);
      if (controller.signal.aborted) return;
      const replacement = candidates.dailyPlan.tasks.find((t) => t.estimatedMinutes <= available);
      if (!replacement) {
        setNotice(zh ? "剩余时间内没有其他合适的练习。" : "No other exercise fits the remaining time.");
        return;
      }
      const tasks = plan.tasks.map((t) => (t.id === task.id ? replacement : t));
      updateRemainingPlan(tasks);
      setQueue(readActivePlanState());
      setData(current => current && ({
        ...current,
        dailyPlan: {
          ...plan,
          tasks,
          totalEstimatedMinutes: plan.totalEstimatedMinutes - task.estimatedMinutes + replacement.estimatedMinutes,
        },
      }));
    } catch {
      if (!controller.signal.aborted) setNotice(zh ? "换题失败，请重试。" : "Could not swap. Try again.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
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
          {first && (
            <StarterCardPanel
              task={first}
              continuing={!!queue || !!first.draftId}
              position={completed.length + 1}
              total={completed.length + plan.tasks.length}
              busy={busy}
              onStart={() => launch(first.card, "practice", first)}
            />
          )}
          {active && active.session.id !== first?.draftId && (
            <Link
              onClick={() => rememberOrigin(active.session.id, "/")}
              className={first || finished ? "mb-4 inline-block text-accent-hover" : "action primary bg-accent mb-4"}
              href={cardTypeRoute(active.card.type, active.session.id)}
            >
              {zh ? "继续上次草稿" : "Resume draft"} · {active.card.title}
            </Link>
          )}
          {notice && (
            <p role="status" className="mb-4 text-warn">
              {notice === "unavailable"
                ? zh ? "已略过不再可用的练习。" : "Skipped exercises that are no longer available."
                : notice === "over-budget"
                ? zh ? "部分暂缓题目已超出剩余时间，未加入当前计划。" : "Some deferred exercises no longer fit the remaining time."
                : notice}
            </p>
          )}
          {!stats.totalCards ? <section className="plan"><h2>{zh?"尚未同步题库":"No exercises synced"}</h2>
            <Link className="action primary" href="/library">{zh?"去题库同步":"Open Library to sync"}</Link></section> : finished ? (
            <section className="plan">
              <h2>{zh ? "今日计划已完成" : "Daily plan complete"}</h2>
              <button className="action primary bg-accent" disabled={busy} onClick={() => rebuild(plan.budgetMinutes)}>
                {zh ? "再练一组" : "Build another plan"}
              </button>
              <Link className="action" href="/library">
                {zh ? "浏览题库" : "Browse library"}
              </Link>
            </section>
          ) : (
            <DailyPlanCard
              plan={plan}
              completedCount={completed.length}
              completedMinutes={completedMinutes}
              boundSessionId={queue?.activeSessionId}
              deferred={options.deferred.length}
              busy={busy}
              onBudget={rebuild}
              onSwap={swap}
              onDefer={(task) => defer([...options.deferred, task.id])}
              onReset={() => defer([])}
              onStart={(task, fresh) => launch(task.card, "practice", undefined, fresh, task.reviewItemId)}
            />
          )}
          {starter && starter.id !== first?.card.id && (
            <div className="mt-6 flex items-center gap-3 flex-wrap text-fg-secondary">
              <span>Hot 100 · {starter.title}</span>
              <button className="action" disabled={busy} onClick={() => launch(starter, "practice")}>
                {t("cc.launchStarter")}
              </button>
              <button className="action" disabled={busy} onClick={() => launch(starter, "learning")}>
                {zh ? "学习" : "Learn"}
              </button>
            </div>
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
                    {zh ? "学习" : "Learn"}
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
  const summary = (sessions: number, seconds: number) => {
    const time = seconds > 0 && seconds < 60 ? "<1" : Math.round(seconds / 60);
    return zh ? `${sessions} 次练习 · ${time} 分钟` :
      `${sessions} ${sessions === 1 ? "session" : "sessions"} · ${time} min`;
  };
  return (
    <aside className="progress-panel">
      <h2>{zh ? "近七天" : "Last 7 days"}</h2>
      <p className="mt-2">
        {summary(count, days.reduce((sum, d) => sum + d.seconds, 0))}
      </p>
      <div className="week">
        {days.map(({ day, count, seconds }) => (
          <div
            key={day.toDateString()}
            title={
              day.toLocaleDateString(zh ? "zh-CN" : "en-US") + " · " + summary(count, seconds)
            }
          >
            <div>
              <i style={{ height: count ? Math.max(6, (seconds / max) * 100) + "%" : 0 }} />
            </div>
            {day.toLocaleDateString(zh ? "zh-CN" : "en-US", { weekday: "narrow" })}
          </div>
        ))}
      </div>
      <h2>{zh ? "独立通过" : "Independent passes"}</h2>
      {data.tracks.map((track) => (
        <Link key={track.tab} href={"/library?tab=" + track.tab}>
          <span className="flex justify-between gap-2">
            <strong>{track.label}</strong>
            {track.passed}/{track.total}
          </span>
          <progress value={track.passed} max={track.total || 1} aria-label={track.label + " passed"} />
        </Link>
      ))}
      <Link href="/review#due">
        {data.stats.dueCount} {zh ? "项待复习" : data.stats.dueCount === 1 ? "review due" : "reviews due"}
      </Link>
      <Link href="/review#weaknesses">
        {data.stats.activeWeaknesses} {zh ? "项薄弱点" : data.stats.activeWeaknesses === 1 ? "weak spot" : "weak spots"}
      </Link>
    </aside>
  );
}
