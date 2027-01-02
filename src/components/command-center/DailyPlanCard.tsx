"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, RotateCcw } from "lucide-react";
import { DAILY_PLAN_PRESETS, type DailyPlanResult, type DailyPlanTask } from "@/core/scheduling";
import { formatCardTypeLabel } from "@/components/lib/ui-types";
import { Options } from "@/components/ui/Options";
import { useLocale } from "@/components/lib/i18n";

interface Props {
  plan: DailyPlanResult;
  completedCount: number;
  completedMinutes: number;
  boundSessionId?: string | null;
  deferred: number;
  busy: boolean;
  onBudget: (value: number) => void;
  onSwap: (task: DailyPlanTask) => void;
  onDefer: (task: DailyPlanTask) => void;
  onReset: () => void;
  onStart: (task: DailyPlanTask, fresh?: boolean) => void;
}

export function DailyPlanCard({
  plan,
  completedCount,
  completedMinutes,
  boundSessionId,
  deferred,
  busy,
  onBudget,
  onSwap,
  onDefer,
  onReset,
  onStart,
}: Props) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [focus, setFocus] = useState(0);
  const { tasks, totalEstimatedMinutes, budgetMinutes } = plan;
  const minutes = totalEstimatedMinutes + completedMinutes;
  const first = tasks[0];

  function exerciseButton(task: DailyPlanTask, position: number) {
    const resume = task.draftId && (task.draftId !== boundSessionId || task.hasSeparateDraft);
    const draft = resume ? (zh ? "草稿" : "Draft") : null;
    const action = resume ? (zh ? "继续单独练习" : "Resume separately") : (zh ? "单独练习" : "Practice separately");
    const details = [
      formatCardTypeLabel(task.card.type),
      task.estimatedMinutes + (zh ? " 分钟" : " min"),
      task.reason === "due" && (zh ? "到期复习" : "Review"),
      task.reason === "weakness" && (zh ? "弱项" : "Weakness"),
      task.subtitle,
    ].filter(Boolean).join(" · ");
    return (
      <button
        disabled={busy}
        aria-label={[position, task.card.title, details, draft, action].filter(Boolean).join(" · ")}
        onClick={() => onStart(task)}
        className="group flex flex-1 items-center gap-3 text-left min-w-0"
      >
        <span className="ordinal">{position}</span>
        <span className="flex-1 min-w-0 wrap-anywhere">
          <strong className="group-hover:text-accent-hover group-focus-visible:text-accent-hover">{task.card.title}</strong>
          <small>
            {details}
            {draft && <> · <span className="text-accent-hover">{draft}</span></>}
          </small>
        </span>
        <span className="flex shrink-0 items-center gap-2 group-hover:text-accent-hover group-focus-visible:text-accent-hover">
          <span className="invisible text-xs group-hover:visible group-focus-visible:visible">{action}</span>
          <ChevronRight size={16} />
        </span>
      </button>
    );
  }

  return (
    <section className="plan">
      <div className="flex items-center justify-between gap-3">
        <h2>{zh ? "今日计划" : "Daily plan"}</h2>
        <select
          aria-label={zh ? "计划时长" : "Time budget"}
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
            {completedMinutes > 0 && <span className="opacity-50" style={{ flex: completedMinutes }} />}
            {tasks.map((task, i) => (
              <span key={task.id} style={{ flex: task.estimatedMinutes }} data-active={i === focus} />
            ))}
            {minutes < budgetMinutes && <i style={{ flex: budgetMinutes - minutes }} />}
          </div>
          <div className="flex items-center justify-between text-[13px] text-fg-secondary">
            <span>
              {completedCount > 0 ? (
                zh ? `已完成 ${completedCount} 题 · 还剩约 ${totalEstimatedMinutes} 分钟` :
                  `${completedCount} done · ~${totalEstimatedMinutes} min left`
              ) : zh
                ? tasks.length + " 道练习"
                : tasks.length + (tasks.length === 1 ? " exercise" : " exercises")}
            </span>
            <span>
              {minutes} / {budgetMinutes} {zh ? "分钟" : "min"} {minutes > budgetMinutes && (zh ? "超出预算" : "over budget")}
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
                {exerciseButton(task, completedCount + i + 1)}
                <Options label={zh ? task.card.title + " 的选项" : "Options for " + task.card.title}>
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
          {(boundSessionId || completedCount > 0) && (
            <p className="mt-3 text-[13px] text-fg-secondary">
              {zh ? "修改时长会重排计划，保留草稿。" : "Changing the budget rebuilds the plan and keeps your drafts."}
            </p>
          )}
        </>
      ) : completedCount > 0 ? (
        <div className="my-4 space-y-3">
          <p className="text-fg-secondary">
            {zh ? `已完成 ${completedCount} 题 · 预计 ${completedMinutes} / ${budgetMinutes} 分钟` :
              `${completedCount} done · estimated ${completedMinutes} / ${budgetMinutes} min`}
          </p>
          <p>{zh ? "当前计划暂无待做题目。" : "No exercises are scheduled for the rest of this plan."}</p>
          <button className="action" disabled={busy} onClick={() => onBudget(budgetMinutes)}>
            {zh ? "再练一组" : "Build another plan"}
          </button>
        </div>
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
