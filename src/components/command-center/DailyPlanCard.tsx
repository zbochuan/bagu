"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Play, RotateCcw } from "lucide-react";
import { DAILY_PLAN_PRESETS, type DailyPlanResult, type DailyPlanTask } from "@/core/scheduling";
import { formatCardTypeLabel } from "@/components/lib/ui-types";
import { Options } from "@/components/ui/Options";
import { useLocale } from "@/components/lib/i18n";

interface Props {
  plan: DailyPlanResult;
  secondary: boolean;
  deferred: number;
  busy: boolean;
  onBudget: (value: number) => void;
  onSwap: (task: DailyPlanTask) => void;
  onDefer: (task: DailyPlanTask) => void;
  onReset: () => void;
  onPlan:(task:DailyPlanTask)=>void;
  onStart: (task: DailyPlanTask, fresh?: boolean) => void;
}

export function DailyPlanCard({
  plan,
  secondary,
  deferred,
  busy,
  onBudget,
  onSwap,
  onDefer,
  onReset,
  onPlan,onStart,
}: Props) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [focus, setFocus] = useState(0);
  const { tasks, totalEstimatedMinutes: minutes, budgetMinutes } = plan;
  const first = tasks[0];
  return (
    <section className="plan">
      <div className="flex items-center justify-between gap-3">
        <h2>{zh ? "今日计划" : "Daily plan"}</h2>
        <select
          aria-label="Time budget"
          disabled={busy}
          value={budgetMinutes}
          onChange={(e) => onBudget(Number(e.target.value))}
        >
          {DAILY_PLAN_PRESETS.map((m) => (
            <option value={m} key={m}>
              {m} {zh ? "分钟" : "min"}
            </option>
          ))}
        </select>
      </div>
      {first ? (
        <>
          <div className="timeline" aria-hidden="true">
            {tasks.map((task, i) => (
              <span key={task.id} style={{ flex: task.estimatedMinutes }} data-active={i === focus} />
            ))}
            {minutes < budgetMinutes && <i style={{ flex: budgetMinutes - minutes }} />}
          </div>
          <div className="flex items-center justify-between text-[13px] text-fg-secondary">
            <span>
              {zh
                ? tasks.length + " 道练习"
                : tasks.length + (tasks.length === 1 ? " exercise" : " exercises")}
            </span>
            <span>
              {minutes} / {budgetMinutes} min {minutes > budgetMinutes && (zh ? "超出预算" : "over budget")}
            </span>
          </div>
          <ol className="mt-4" onMouseLeave={() => setFocus(0)}>
            {tasks.map((task, i) => (
              <li
                key={task.id}
                className="plan-row"
                onMouseEnter={() => setFocus(i)}
                onFocus={() => setFocus(i)}
              >
                <button
                  disabled={busy}
                  title={zh?"仅练这一题":"Practice just this exercise"}
                  onClick={() => onStart(task)}
                  className="group flex flex-1 items-center gap-4 text-left min-w-0"
                >
                  <span className="ordinal">{i + 1}</span>
                  <span className="flex-1">
                    <strong className="group-hover:text-accent-hover">{task.card.title}</strong>
                    <small>
                      {formatCardTypeLabel(task.card.type)}
                      {task.reason === "due"
                        ? zh
                          ? " · 到期复习"
                          : " · Review"
                        : task.reason === "weakness"
                          ? zh
                            ? " · 弱项"
                            : " · Weakness"
                          : ""}
                      {task.subtitle && " · " + task.subtitle}
                    </small>
                  </span>
                  <span className="text-accent-hover text-xs">{task.draftId ? (zh?"继续":"Continue") : (zh?"单题":"Single")}</span>
                  <span className="text-fg-secondary text-[13px]">{task.estimatedMinutes} min</span>
                  <ChevronRight size={15} />
                </button>
                <Options label={"Options for " + task.card.title}>
                  <button disabled={busy} onClick={() => onSwap(task)}>
                    {zh ? "换一题" : "Swap"}
                  </button>
                  <button disabled={busy} onClick={() => onDefer(task)}>
                    {zh ? "今天暂缓" : "Defer for today"}
                  </button>
                  {task.draftId && (
                    <button disabled={busy} onClick={() => onStart(task, true)}>
                      {zh ? "重新开始，保留草稿" : "Start fresh, keep draft"}
                    </button>
                  )}
                </Options>
              </li>
            ))}
          </ol>
          <button
            className={secondary ? "action" : "action bg-accent primary"}
            disabled={busy}
            onClick={() => onPlan(first)}
          >
            <Play size={15} />
            {first.draftId ? (zh ? "继续计划" : "Continue plan") : zh ? "开始计划" : "Start plan"}
          </button>
        </>
      ) : (
        <p className="my-6 text-fg-secondary">
          {zh ? "暂无计划任务。" : "No exercises scheduled. "}
          <Link className="text-accent-hover" href="/library">
            {zh ? "浏览题库" : "Browse library"}
          </Link>
        </p>
      )}
      {deferred > 0 && (
        <button disabled={busy} onClick={onReset} className="action">
          <RotateCcw size={14} />
          {zh ? "撤销暂缓" : "Undo deferrals"} ({deferred})
        </button>
      )}
    </section>
  );
}
