"use client";
// @see doc/subsystems/web-arenas.md
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, ChevronRight, History, Target } from "lucide-react";
import { useLocale } from "../lib/i18n";
import { rememberOrigin, STUDY_ACTIVITY_ORIGIN } from "../lib/practice-origin";
import { cardTypeRoute, type CommandCenterData } from "../lib/ui-types";
import { activityWindow, groupActivity, pageForDate } from "./activity-calendar";
import { StudyMap, summary } from "./StudyMap";
import { StudyLog } from "./StudyLog";

function TrackProgress({ tracks }: Pick<CommandCenterData, "tracks">) {
  const zh = useLocale().locale === "zh";
  const studied = zh ? "已练习" : "Studied";
  const passed = zh ? "独立通过" : "Independent passes";
  return (
    <section className="study-tracks">
      <h2>{zh ? "各方向进度" : "Track progress"}</h2>
      <div className="track-legend">
        <span><i />{studied}</span>
        <span><i />{passed}</span>
      </div>
      {tracks.map(track => {
        const seen = track.studied ?? track.passed;
        const width = (n: number) => 100 * n / Math.max(1, track.total) + "%";
        return (
          <Link href={"/library?tab=" + track.tab} key={track.tab} className="study-track">
            <span className="track-name"><strong>{track.label}</strong><ChevronRight size={14} /></span>
            <span className="track-bar" aria-hidden="true">
              <i style={{ width: width(seen) }} />
              <i style={{ width: width(track.passed) }} />
            </span>
            <span className="track-stats">
              <span>{seen}/{track.total} {zh ? "已练习" : "studied"}</span>
              <span>{track.passed} {zh ? "独立通过" : "independent"}</span>
            </span>
          </Link>
        );
      })}
    </section>
  );
}

export function StudyActivity({ data }: { data: CommandCenterData }) {
  const zh = useLocale().locale === "zh";
  const [log, setLog] = useState<{ date?: string; period: number } | null>(null);
  const today = new Date();
  const range = activityWindow(today, 0, 13);
  const groups = groupActivity(data.activity, range.start, range.end);
  const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
  const week = data.activity.filter(item => new Date(item.endedAt) >= weekStart && new Date(item.endedAt) < range.end);
  const latest = data.activity[0];
  const lastPage = data.lastActivityAt ? pageForDate(today, new Date(data.lastActivityAt)) : 0;
  const { dueCount, activeWeaknesses } = data.stats;
  return (
    <>
      <aside className="progress-panel">
        <div className="study-heading">
          <h2>{zh ? "学习足迹" : "Study activity"}</h2>
          <button type="button" aria-haspopup="dialog" onClick={() => setLog({ period: lastPage })}>
            {zh ? "查看学习记录" : "View activity log"} <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        </div>
        <p className="study-week">{zh ? "近七天" : "Last 7 days"} · {summary(week, zh)}</p>
        <StudyMap key={range.end.getTime()} range={range} groups={groups}
          onPick={date => setLog({ date, period: 0 })} />
        {latest ? (
          <Link className="study-recent" prefetch={false} href={cardTypeRoute(latest.cardType, latest.sessionId)}
            onClick={() => rememberOrigin(latest.sessionId, STUDY_ACTIVITY_ORIGIN)}>
            <History size={16} />
            <span>{zh ? "最近一次" : "Last session"} · {new Date(latest.endedAt).toLocaleDateString(
              zh ? "zh-CN" : "en-US", { month: "short", day: "numeric" })}
              <strong>{latest.cardTitle}</strong>
            </span>
            <ChevronRight size={14} />
          </Link>
        ) : data.lastActivityAt ? (
          <button type="button" className="study-recent" onClick={() => setLog({ period: lastPage })}>
            <History size={16} /><span>{zh ? "上次练习" : "Last session"}
              <strong>{new Date(data.lastActivityAt).toLocaleDateString(zh ? "zh-CN" : "en-US", { dateStyle: "medium" })}</strong>
            </span><ChevronRight size={14} />
          </button>
        ) : (
          <Link className="study-recent" href="/library?tab=python-course">
            <BookOpen size={16} />
            <span>{zh ? "想先找回手感？" : "Getting back into coding?"}
              <strong>{zh ? "用 Python 热身 10 分钟" : "Try a 10-minute Python lesson"}</strong>
            </span>
            <ChevronRight size={14} />
          </Link>
        )}
        <TrackProgress tracks={data.tracks} />
        <div className="study-review">
          <Link href="/review#due"><History size={14} />
            {dueCount} {zh ? "项待复习" : dueCount === 1 ? "review due" : "reviews due"}
          </Link>
          <Link href="/review#weaknesses"><Target size={14} />
            {activeWeaknesses} {zh ? "项薄弱点" : activeWeaknesses === 1 ? "weak spot" : "weak spots"}
          </Link>
        </div>
      </aside>
      {log && <StudyLog data={data} initial={log} onClose={() => setLog(null)} />}
    </>
  );
}
