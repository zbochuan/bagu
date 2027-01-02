"use client";
// @see doc/subsystems/web-arenas.md
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, CalendarDays, CheckCheck, ChevronLeft, ChevronRight, CodeXml, X } from "lucide-react";
import type { StudyEntry } from "@/core/ports";
import { useLocale } from "../lib/i18n";
import { rememberOrigin, STUDY_ACTIVITY_ORIGIN } from "../lib/practice-origin";
import { apiGet } from "../lib/api-client";
import { cardTypeRoute, type CommandCenterData } from "../lib/ui-types";
import { activityWindow, dayKey, groupActivity, pageForDate } from "./activity-calendar";
import { StudyMap, duration, summary } from "./StudyMap";

function Entry({ entry }: { entry: StudyEntry }) {
  const zh = useLocale().locale === "zh";
  const learning = entry.mode === "learning";
  const Icon = entry.independentPass ? CheckCheck : learning ? BookOpen : CodeXml;
  const result = entry.independentPass ? zh ? "独立通过" : "Independent pass"
    : learning ? zh ? "学习" : "Learning"
    : entry.solutionExposed ? zh ? "查看了解答" : "Solution viewed"
    : zh ? "练习" : "Practice";

  return (
    <Link className="study-entry" href={cardTypeRoute(entry.cardType, entry.sessionId)}
      prefetch={false} onClick={() => rememberOrigin(entry.sessionId, STUDY_ACTIVITY_ORIGIN)}
      data-session-id={entry.sessionId} data-outcome={entry.independentPass ? "pass" : entry.mode}>
      <Icon size={18} />
      <span><strong>{entry.cardTitle}</strong>
        <span>{result} · {duration(entry.elapsedSeconds, zh)}</span>
      </span>
      <time dateTime={entry.endedAt}>
        {new Date(entry.endedAt).toLocaleTimeString(zh ? "zh-CN" : "en-US", {
          hour: "2-digit", minute: "2-digit", hourCycle: "h23",
        })}
      </time>
      <ChevronRight size={15} />
    </Link>
  );
}

interface Props {
  data: CommandCenterData;
  initial: { period: number; date?: string };
  onClose: () => void;
}

export function StudyLog({ data, initial, onClose }: Props) {
  const zh = useLocale().locale === "zh";
  const locale = zh ? "zh-CN" : "en-US";
  const dialog = useRef<HTMLDialogElement>(null);
  const localDay = dayKey(new Date());
  const today = useMemo(() => new Date(localDay + "T12:00:00"), [localDay]);
  const [view, setView] = useState(initial);
  // A selected date may move into the preceding period when a new week starts.
  const selected = view.date;
  const period = selected ? pageForDate(today, new Date(selected + "T12:00:00")) : view.period;
  const setSelected = (date?: string) => setView({ period, date });
  const [attempt, setAttempt] = useState(0);
  const range = useMemo(() => activityWindow(today, period), [today, period]);
  const [result, setArchive] = useState<{ range?: typeof range; entries?: StudyEntry[]; error?: boolean }>({});
  const archive = result.range === range ? result : {};
  const entries = period === 0 ? data.activity : archive.entries;
  const groups = useMemo(() => groupActivity(entries ?? [], range.start, range.end), [entries, range]);
  const items = Array.from(groups.values()).flat();
  const passed = new Set(items.filter(item => item.independentPass).map(item => item.cardId)).size;
  const earliest = data.firstActivityAt ? pageForDate(today, new Date(data.firstActivityAt)) : 0;

  // Close before React detaches the dialog so the browser can restore its opener.
  useLayoutEffect(() => {
    const popup = dialog.current!;
    popup.showModal();
    return () => popup.close();
  }, []);

  // Keep a usable paging control focused when an action disappears or becomes disabled.
  useLayoutEffect(() => {
    const popup = dialog.current;
    const active = document.activeElement;
    if (!popup?.open) return;
    if (active && active !== popup && popup.contains(active) && !active.matches(":disabled")) return;
    popup.querySelector<HTMLButtonElement>(".sl-period button:enabled")?.focus();
  }, [period, earliest, attempt]);

  useEffect(() => {
    if (!period) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ from: range.start.toISOString(), to: range.end.toISOString() });
    apiGet<{ activity: StudyEntry[] }>("/api/history/activity?" + params, controller.signal)
      .then(({ activity }) => {
        if (!controller.signal.aborted) setArchive({ range, entries: activity });
      })
      .catch(() => {
        if (!controller.signal.aborted) setArchive({ range, error: true });
      });
    return () => controller.abort();
  }, [range, period, attempt]);

  const move = (page: number) => {
    setArchive({});
    setView({ period: page });
  };
  const showAll = () => {
    dialog.current?.querySelector<HTMLButtonElement>('[data-date][tabindex="0"]')?.focus();
    setSelected(undefined);
  };
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const visible = selected ? [selected] : Array.from(groups.keys());

  return (
    <dialog ref={dialog} className="study-log" aria-labelledby="activity-title"
      onCancel={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sl-inner">
        <div className="sl-heading">
          <h2 id="activity-title"><CalendarDays size={20} />{zh ? "学习记录" : "Activity log"}</h2>
          <button type="button" aria-label={zh ? "关闭学习记录" : "Close activity log"} onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="sl-period">
          <button type="button" aria-label={zh ? "往前 26 周" : "Previous 26 weeks"}
            disabled={period >= earliest} onClick={() => move(period + 1)}><ChevronLeft size={16} /></button>
          <span>{dates.formatRange(range.start, new Date(range.end.getTime() - 1))}</span>
          <button type="button" aria-label={zh ? "往后 26 周" : "Next 26 weeks"}
            disabled={period === 0} onClick={() => move(period - 1)}><ChevronRight size={16} /></button>
          {period > 0 && <button className="sl-now" onClick={() => move(0)}>{zh ? "最近 26 周" : "Latest 26 weeks"}</button>}
        </div>
        {!entries ? <div className="sl-message" role="status">
          {archive.error ? <>
            {zh ? "无法加载这段时间的记录。" : "Couldn't load this period."}
            <button className="action" onClick={() => { setArchive({}); setAttempt(attempt + 1); }}>
              {zh ? "重试" : "Retry"}
            </button>
          </> : zh ? "正在加载…" : "Loading…"}
        </div> : <>
          <div className="sl-stats">
            <span><b>{groups.size}</b>{zh ? "学习天数" : groups.size === 1 ? "active day" : "active days"}</span>
            <span><b>{items.length}</b>{zh ? "完成次数" : items.length === 1 ? "session" : "sessions"}</span>
            <span><b>{passed}</b>{zh ? "独立通过题数" : passed === 1 ? "card passed independently" : "cards passed independently"}</span>
          </div>
          <StudyMap key={range.end.getTime()} range={range} groups={groups} selected={selected ?? ""}
            onPick={date => setSelected(selected === date ? undefined : date)} />
          <div className="sl-records-heading">
            <h3>{zh ? "练习与课程" : "Exercises and lessons"}</h3>
            {selected && <button type="button" onClick={showAll}>{zh ? "显示全部日期" : "Show all days"}</button>}
          </div>
          <div className="sl-records" key={String(period) + selected} tabIndex={0}
            role="region" aria-label={zh ? "已完成的练习与课程" : "Completed exercises and lessons"}>
            {!visible.length && <p className="sl-empty">{zh ? "这段时间没有学习记录。" : "No sessions in this period."}</p>}
            {visible.map(day => {
              const sessions = groups.get(day) ?? [];
              return <section key={day}>
                <h4>{dates.format(new Date(day + "T12:00:00"))}
                  <span>{summary(sessions, zh)}</span>
                </h4>
                {!sessions.length && <p className="sl-empty">{zh ? "这一天没有完成记录。" : "No sessions completed on this day."}</p>}
                {sessions.map(entry => <Entry key={entry.sessionId} entry={entry} />)}
              </section>;
            })}
          </div>
        </>}
      </div>
    </dialog>
  );
}
