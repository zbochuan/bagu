"use client";

import { Play } from "lucide-react";
import type { DailyPlanTask } from "@/core/scheduling";
import { formatCardTypeLabel } from "@/components/lib/ui-types";
import { useLocale } from "@/components/lib/i18n";

export function StarterCardPanel({
  task,
  continuing,
  position,
  total,
  busy,
  onStart,
}: {
  task: DailyPlanTask;
  continuing: boolean;
  position: number;
  total: number;
  busy: boolean;
  onStart: () => void;
}) {
  const zh = useLocale().locale === "zh";
  const { card } = task;
  return (
    <section className="feature">
      <svg className="feature-art" aria-hidden="true" viewBox="0 0 190 160" fill="none">
        {[3, 2, 1, 0].map((layer) => (
          <g key={layer} transform={"translate(0 " + layer * 16 + ")"}>
            <path
              d="M15 56 95 12 175 56 95 100Z"
              stroke={layer ? "#756da8" : "#b9adff"}
              strokeWidth="1.5"
              fill={layer ? "#25243e" : "#423c71"}
            />
            <path d="M15 56v6l80 44 80-44v-6L95 100Z" stroke="#9186d7" fill="#302d54" />
          </g>
        ))}
        <path
          d="m82 46-23 6 10 13m38 1 23-6-10-13m-14-8L83 74"
          stroke="#e6e1ff"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <p>
        {zh ? "下一题" : "Up next"} · {position} / {total}
        {task.reason === "due" && (zh ? " · 到期复习" : " · Review")}
        {task.reason === "weakness" && (zh ? " · 薄弱点" : " · Weak point")}
      </p>
      <h2 className="wrap-anywhere">{card.title}</h2>
      <div className="max-w-[72%] wrap-anywhere text-fg-secondary text-[13px]">
        {card.domain === "python_basics" ? "Python 2h Course" : formatCardTypeLabel(card.type)}
        {" · "}{task.estimatedMinutes} {zh ? "分钟" : "min"}
        {task.subtitle && " · " + task.subtitle}
      </div>
      <button className="action bg-accent primary mt-5" disabled={busy} onClick={onStart}>
        <Play size={15} />
        {continuing ? (zh ? "继续计划" : "Continue plan") : zh ? "开始计划" : "Start plan"}
      </button>
    </section>
  );
}
