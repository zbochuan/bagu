"use client";

import { useRef } from "react";
import Link from "next/link";
import { BookOpen, Circle, CircleCheck, CircleDot, Clock, PencilLine, RotateCcw, TriangleAlert } from "lucide-react";
import type { CardRecord, SessionMode } from "@/core/contracts";
import type { CardMasteryInfo } from "@/core/content/mastery";
import { hot100 } from "@/core/hot100";
import { formatSkillLabel } from "@/components/coding/evidence-labels";
import { useLocale } from "@/components/lib/i18n";
import {
  cardTypeRoute,
  formatShortDate,
  formatStageLabel,
  type ActiveDraftSummary,
} from "@/components/lib/ui-types";
import { Options } from "@/components/ui/Options";

const icons = {
  weakness: TriangleAlert,
  due: Clock,
  draft: RotateCcw,
  mastered: CircleCheck,
  studied: CircleDot,
  unpracticed: Circle,
};

export interface ArenaCardItemProps {
  card: CardRecord;
  mastery: CardMasteryInfo;
  activeDraft?: ActiveDraftSummary;
  selectedMode?: SessionMode;
  isPrimaryDraft?: boolean;
  launching: boolean;
  discarding?: boolean;
  onResume: (session: string, card: string) => void;
  onLaunch: (card: CardRecord) => void;
  onDiscardDraft: (cardId: string, draft: ActiveDraftSummary) => void;
}

export function ArenaCardItem({
  card,
  mastery,
  activeDraft: draft,
  selectedMode,
  isPrimaryDraft,
  launching,
  discarding,
  onResume,
  onLaunch,
  onDiscardDraft,
}: ArenaCardItemProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const problem = hot100.get(card.id);
  const { locale } = useLocale();
  const zh = locale === "zh";
  const modes = zh ? { learning: "学习", practice: "练习" } : { learning: "Learning", practice: "Practice" };
  const ModeIcon = draft?.mode === "learning" ? BookOpen : PencilLine;
  const status = draft ? "draft" : mastery.status;
  const Icon = icons[status];
  const label = status === "mastered" ? (zh ? "独立通过" : "Independent pass") : status;
  const busy = launching || discarding;
  return (
    <div id={"question-" + card.id} className="question" data-status={status}>
      <span className="state" title={mastery.weaknessTitle ?? label}>
        <Icon size={16} aria-label={label} />
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
        <span className="question-name">
          {problem && <span className="text-fg-muted mr-2">#{problem.number}</span>}
          {card.title}
        </span>
        {draft && (
          <span className="inline-flex items-center gap-1 text-xs text-accent-hover">
            <ModeIcon size={14} aria-hidden="true" />
            {modes[draft.mode]}
          </span>
        )}
      </span>
      <span className="capitalize">{card.difficulty}</span>
      <span>{card.timeBudgetMin} min</span>
      {draft ? (
        <Link
          onClick={() => onResume(draft.sessionId, card.id)}
          href={cardTypeRoute(card.type, draft.sessionId)}
          className={isPrimaryDraft ? "launch bg-accent primary" : "launch"}
          aria-label={zh ? `继续${modes[draft.mode]} · ${card.title}` : `Continue ${modes[draft.mode]} draft · ${card.title}`}
        >
          {zh ? "继续" : "Continue"}
        </Link>
      ) : (
        <button className="launch" disabled={busy} onClick={() => onLaunch(card)}>
          {launching ? "…" : zh ? "开始" : "Start"}
        </button>
      )}
      <Options label={"Details for " + card.title}>
        <p>{card.skillIds.map(formatSkillLabel).join(", ")}</p>
        <p className="capitalize">
          {label}
          {mastery.weaknessTitle && " · " + mastery.weaknessTitle}
        </p>
        {problem && (
          <a href={"https://leetcode.cn/problems/" + problem.slug + "/"} target="_blank" rel="noreferrer">
            LeetCode #{problem.number} ↗
          </a>
        )}
        {draft && (
          <>
            <p>
              {draft.count} {draft.count === 1 ? "draft" : "drafts"} · {formatStageLabel(draft.stage)}
              <br />
              {formatShortDate(draft.updatedAt, locale)}
            </p>
            <button disabled={busy} onClick={() => onLaunch(card)}>
              {selectedMode
                ? zh ? `开始${modes[selectedMode]}，保留草稿` : `Start ${modes[selectedMode]} · keep draft`
                : zh ? "重新开始，保留草稿" : "Start fresh, keep draft"}
            </button>
            <button disabled={busy} className="text-fail" onClick={() => dialog.current?.showModal()}>
              {zh ? "丢弃草稿…" : "Discard draft…"}
            </button>
          </>
        )}
      </Options>
      {draft && (
        <dialog
          ref={dialog}
          className="discard"
          aria-label="Discard draft"
          onCancel={(e) => {
            if (busy) e.preventDefault();
          }}
        >
          <h2>{zh ? "丢弃草稿？" : "Discard draft?"}</h2>
          <strong>{card.title}</strong>
          <p>
            {draft.mode} · {formatStageLabel(draft.stage)} · {formatShortDate(draft.updatedAt, locale)}
          </p>
          <p>
            {zh
              ? "将永久删除这份草稿及对话，其他草稿会保留。"
              : "This permanently deletes this draft and its conversation. Other drafts are kept."}
          </p>
          <div className="flex justify-end gap-2">
            <button className="action" autoFocus disabled={busy} onClick={() => dialog.current?.close()}>
              {zh ? "取消" : "Cancel"}
            </button>
            <button
              className="action text-fail"
              disabled={busy}
              onClick={() => {
                dialog.current?.close();
                onDiscardDraft(card.id, draft);
              }}
            >
              {zh ? "确认丢弃" : "Discard draft"}
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
