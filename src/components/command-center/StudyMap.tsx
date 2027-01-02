"use client";
// @see doc/subsystems/web-arenas.md
import { useRef, useState, type CSSProperties } from "react";
import type { StudyEntry } from "@/core/ports";
import { useLocale } from "../lib/i18n";
import { dayKey, type activityWindow } from "./activity-calendar";

export function duration(seconds: number, zh: boolean) {
  const minutes = seconds > 0 && seconds < 60 ? "<1" : Math.round(seconds / 60);
  return minutes + (zh ? " 分钟" : " min");
}

export function summary(items: StudyEntry[], zh: boolean) {
  const n = items.length;
  const time = duration(items.reduce((sum, item) => sum + item.elapsedSeconds, 0), zh);
  return (zh ? n + " 次" : n + (n === 1 ? " session" : " sessions")) + " · " + time;
}

interface Props {
  range: ReturnType<typeof activityWindow>;
  groups: Map<string, StudyEntry[]>;
  selected?: string;
  onPick: (day: string) => void;
}

const shifts: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 };

export function StudyMap({ range, groups, selected, onPick }: Props) {
  const zh = useLocale().locale === "zh";
  const locale = zh ? "zh-CN" : "en-US";
  const { days, end } = range;
  const today = dayKey(new Date());
  const last = days.findLastIndex(day => day < end);
  const columns = days.length / 7;
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [cursor, setCursor] = useState(() => {
    const initial = days.findIndex(day => dayKey(day) === selected);
    return initial < 0 ? last : initial;
  });
  const [hover, setHover] = useState<number>();
  const [focus, setFocus] = useState<number>();
  const preview = days[hover ?? focus ?? -1];
  const months = new Intl.DateTimeFormat(locale, { month: "short" });
  const dates = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric" });
  const label = (day: Date) => dates.format(day) + " · " + summary(groups.get(dayKey(day)) ?? [], zh);

  return (
    <div className="activity-map" style={{ "--weeks": columns } as CSSProperties}>
      <div className="am-months" aria-hidden="true">
        {days.map((day, i) => {
          if (day.getDate() !== 1 || day >= end) return null;
          const column = Math.floor(i / 7);
          return <span key={dayKey(day)} style={{ gridColumn: column + 1 }}
            className={column >= columns - 1 ? "am-end" : ""}>{months.format(day)}</span>;
        })}
      </div>
      <div className="am-weekdays" aria-hidden="true">
        {(zh ? ["一","三","五"] : ["M","W","F"]).map(name => <span key={name}>{name}</span>)}
      </div>
      <div className="am-grid" role="group"
        aria-label={zh ? "学习日历，按方向键选择日期" : "Study calendar. Use arrow keys to choose a day."}
        onMouseLeave={() => setHover(undefined)} onBlur={() => setFocus(undefined)}>
        {days.map((day, i) => {
          const key = dayKey(day);
          if (day >= end) return <span key={key} aria-hidden="true" />;
          const count = groups.get(key)?.length ?? 0;
          return (
            <button type="button" key={key} ref={el => { buttons.current[i] = el; }}
              data-date={key} data-level={Math.min(count, 4)}
              aria-label={label(day)} aria-pressed={selected !== undefined ? selected === key : undefined}
              aria-current={key === today ? "date" : undefined}
              tabIndex={i === cursor ? 0 : -1}
              onFocus={() => { setCursor(i); setFocus(i); }}
              onMouseEnter={() => setHover(i)}
              onClick={() => onPick(key)}
              onKeyDown={event => {
                if (event.altKey || event.ctrlKey || event.metaKey) return;
                const offset = shifts[event.key];
                if (offset === undefined && event.key !== "Home" && event.key !== "End") return;
                event.preventDefault();
                setHover(undefined);
                const next = offset === undefined ? (event.key === "Home" ? 0 : last) : i + offset;
                if (next >= 0 && next <= last) buttons.current[next]?.focus();
              }}
            />
          );
        })}
      </div>
      <div className="am-caption">
        {preview ? <span>{label(preview)}</span> : (
          <div className="am-scale">
            <span>{zh ? "少" : "Less"}</span>
            {[0, 1, 2, 3, 4].map(n => <i key={n} data-level={n} />)}
            <span>{zh ? "多" : "More"}</span>
          </div>
        )}
      </div>
    </div>
  );
}
