"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Clock,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
  Target,
} from "lucide-react";
import { formatHot100Topic, hot100 } from "@/core/hot100";
import type { SessionMode } from "@/core/contracts";
import { apiGet, apiPost } from "@/components/lib/api-client";
import {
  cardTypeRoute,
  formatDomainLabel,
  formatRelativeDue,
  formatShortDate,
  formatStageLabel,
  type CommandCenterData,
} from "@/components/lib/ui-types";
import { CardTypeBadge, DifficultyBadge } from "@/components/ui/Badges";
import { useLocale } from "@/components/lib/i18n";
import { usePrivacyPolicy } from "@/components/layout/AppShell";

import { PracticeHistory } from "./PracticeHistory";
export function CommandCenterView() {
  const router = useRouter();
  const { setPrivacyPolicy } = usePrivacyPolicy();
  const { locale, t } = useLocale();
  const [data, setData] = useState<CommandCenterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [modeMap, setModeMap] = useState<Record<string, SessionMode>>({});
  const [starterMode, setStarterMode] = useState<SessionMode>("practice");
  const [launchingKey, setLaunchingKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<CommandCenterData>("/api/command-center");
      setData(res);
      if (res.privacyPolicy) {
        setPrivacyPolicy(res.privacyPolicy);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Command Center");
    } finally {
      setLoading(false);
    }
  }, [setPrivacyPolicy]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    setError(null);
    try {
      const report = await apiPost<{
        added: number;
        updated: number;
        moved: number;
        archived: number;
        restored: number;
        unchanged: number;
      }>("/api/sync", {});
      setSyncMessage(
        `Synced: +${report.added} added, ${report.updated} updated, ${report.unchanged} unchanged`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const handleLaunch = async (
    cardId: string,
    cardType: CommandCenterData["dueQueue"][number]["card"]["type"],
    mode: SessionMode,
    reviewItemId?: string,
    key = cardId,
  ) => {
    setLaunchingKey(key);
    setError(null);
    try {
      const res = await apiPost<{ session: { id: string } }>("/api/sessions", {
        cardId,
        mode,
        reviewItemId,
      });
      router.push(cardTypeRoute(cardType, res.session.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start session");
      setLaunchingKey(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="flex flex-1 items-center justify-center py-24 text-sm text-fg-muted">
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
        Loading Command Center...
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-8 space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="font-mono text-xs uppercase tracking-widest text-accent-cyan mb-1">
            {t("cc.eyebrow")}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-fg-primary">
            {t("cc.title")}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSync()}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-fg-primary hover:bg-hover disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            {t("cc.syncContent")}
          </button>
          <Link
            href="/library?tab=algorithms"
            className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-fg-primary hover:bg-hover transition-colors"
          >
            {t("cc.hot100")}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {syncMessage ? (
        <div className="rounded-lg border border-pass/35 bg-pass/10 px-4 py-2 text-xs text-pass font-mono">
          {syncMessage}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-lg border border-fail/35 bg-fail/10 px-4 py-2.5 text-xs text-fail">
          {error}
        </div>
      ) : null}

      {/* Resume Active Draft Banner */}
      {data?.activeSession ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-accent/40 bg-accent/10 px-5 py-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-accent-cyan animate-pulse" />
              <span className="font-mono text-xs uppercase tracking-wider text-accent-cyan">
                {t("cc.activeDraft")}
              </span>
              <span className="rounded border border-border-strong bg-surface/80 px-1.5 py-0.5 font-mono text-xs text-fg-secondary">
                {formatStageLabel(data.activeSession.session.stage)}
              </span>
              <span className="rounded border border-border-strong bg-surface/80 px-1.5 py-0.5 font-mono text-xs uppercase text-fg-secondary">
                {data.activeSession.session.mode}
              </span>
            </div>
            <h2 className="text-base font-semibold text-fg-primary">
              {data.activeSession.card.title}
            </h2>
            <p className="font-mono text-xs text-fg-secondary">
              Last checkpoint {formatShortDate(data.activeSession.session.updatedAt)} · v
              {data.activeSession.session.version}
            </p>
          </div>
          <Link
            href={cardTypeRoute(
              data.activeSession.card.type,
              data.activeSession.session.id,
            )}
            className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-bg-hover transition-colors"
          >
            <Play className="h-3.5 w-3.5" />
            {t("cc.resumeDraft")}
          </Link>
        </div>
      ) : null}

      {/* Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-fg-muted mb-2">
            <span>{t("cc.reviewsDue")}</span>
            <Clock className="h-3.5 w-3.5 text-accent-cyan" />
          </div>
          <div className="font-mono text-2xl font-semibold text-fg-primary">
            {data?.stats.dueCount ?? 0}
          </div>
          <div className="mt-1 font-mono text-xs text-fg-muted">
            {locale === "zh"
              ? `共 ${data?.stats.totalCards ?? 0} 张练习卡`
              : `of ${data?.stats.totalCards ?? 0} practice cards`}
          </div>
        </div>

        <Link href="/library?tab=algorithms" className="rounded-xl border border-border-subtle bg-surface p-4 hover:border-accent">
          <div className="flex items-center justify-between text-xs text-fg-muted mb-2">
            <span>{t("cc.hot100")}</span>
            <Target className="h-3.5 w-3.5 text-pass" />
          </div>
          <div className="font-mono text-2xl font-semibold text-fg-primary">
            {data?.stats.hotPassed ?? 0}<span className="text-sm text-fg-muted"> / 100 passed</span>
          </div>
          <progress aria-label="Hot 100 passed" className="h-1 w-full accent-pass"
            value={data?.stats.hotPassed ?? 0} max={100} />
        </Link>

        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-fg-muted mb-2">
            <span>{t("cc.activeWeaknesses")}</span>
            <AlertTriangle className="h-3.5 w-3.5 text-warn" />
          </div>
          <div className="font-mono text-2xl font-semibold text-fg-primary">
            {data?.stats.activeWeaknesses ?? 0}
          </div>
          <div className="mt-1 font-mono text-xs text-fg-muted">
            {t("cc.needsAttention")}
          </div>
        </div>

        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-fg-muted mb-2">
            <span>{t("cc.completedRuns")}</span>
            <Activity className="h-3.5 w-3.5 text-accent-hover" />
          </div>
          <div className="font-mono text-2xl font-semibold text-fg-primary">
            {data?.stats.totalCompletedSessions ?? 0}
          </div>
          <div className="mt-1 font-mono text-xs text-fg-muted">
            {t("cc.practiceAndLearning")}
          </div>
        </div>
      </div>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Due Review Queue (2 cols) */}
        <section className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-fg-primary">
              <Layers className="h-4 w-4 text-accent-hover" />
              {t("cc.dueQueue")}
            </h2>
            <span className="font-mono text-xs text-fg-muted">
              {t("cc.earliestFirst")}
            </span>
          </div>

          {!data || data.dueQueue.length === 0 ? (
            <div className="rounded-xl border border-border-subtle bg-surface p-6 space-y-4">
              <div className="flex items-start gap-3">
                <Sparkles className="h-5 w-5 text-accent-cyan shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-fg-primary">
                    {t("cc.noReviewsDue")}
                  </h3>
                  <p className="mt-1 text-xs text-fg-secondary leading-relaxed">
                    {data?.starterCard
                      ? "Rate a practice attempt to schedule its first review. New problems can wait until you’re ready."
                      : "No cards indexed yet. Click Sync Content to load Hot 100 and the interview exercises."}
                  </p>
                </div>
              </div>

              {data?.starterCard ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-strong bg-elevated/60 p-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <CardTypeBadge type={data.starterCard.type} />
                      <DifficultyBadge difficulty={data.starterCard.difficulty} />
                      <span className="font-mono text-xs text-accent-cyan">
                        {data.starterCard.type === "leetcode" ? "HOT 100" : "STARTER"}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-fg-primary">
                      {data.starterCard.title}
                    </div>
                    <div className="font-mono text-xs text-fg-muted">
                      {(() => {
                        const hot = hot100.get(data.starterCard.id);
                        if (!hot) return data.starterCard.id;
                        return locale === "zh"
                          ? hot.title
                          : `LeetCode #${hot.number} · ${formatHot100Topic(hot.topic, locale)}`;
                      })()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={starterMode}
                      onChange={(e) => setStarterMode(e.target.value as SessionMode)}
                      className="rounded-md border border-border-strong bg-canvas px-2 py-1.5 text-xs text-fg-primary"
                    >
                      <option value="practice">Practice</option>
                      <option value="learning">Learning</option>
                    </select>
                    <button
                      type="button"
                      disabled={launchingKey === "starter"}
                      onClick={() =>
                        void handleLaunch(
                          data.starterCard!.id,
                          data.starterCard!.type,
                          starterMode,
                          undefined,
                          "starter",
                        )
                      }
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-50 transition-colors ${
                        data.activeSession
                          ? "border border-border-strong bg-elevated text-fg-primary hover:bg-hover"
                          : "bg-accent text-white hover:bg-accent-bg-hover"
                      }`}
                    >
                      {launchingKey === "starter" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      {t("cc.launchStarter")}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSync()}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-white hover:bg-accent-bg-hover disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                  Sync Seed Pack
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface overflow-hidden">
              {data.dueQueue.map((entry, idx) => {
                const selectedMode = modeMap[entry.reviewItem.id] ?? "practice";
                const isPrimaryDue = !data.activeSession && idx === 0;
                return (
                  <div
                    key={entry.reviewItem.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-hover/35 transition-colors"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <CardTypeBadge type={entry.card.type} />
                        <DifficultyBadge difficulty={entry.card.difficulty} />
                        {entry.reviewItem.targetType === "skill_task" ? (
                          <span className="rounded border border-warn/35 bg-warn/10 px-1.5 py-0.5 font-mono text-xs text-warn">
                            SKILL TASK
                          </span>
                        ) : null}
                        <span
                          className={`font-mono text-xs ${
                            entry.isOverdue ? "text-fail" : "text-accent-cyan"
                          }`}
                        >
                          {entry.fsrsState.reps ? formatRelativeDue(entry.fsrsState.due) : "New task"}
                        </span>
                      </div>
                      <div className="truncate text-sm font-medium text-fg-primary">
                        {entry.reviewItem.targetType === "skill_task"
                          ? entry.reviewItem.prompt
                          : entry.card.title}
                      </div>
                      <div className="font-mono text-xs text-fg-muted">
                        {(() => {
                          const hot = hot100.get(entry.card.id);
                          if (!hot) return formatDomainLabel(entry.card.domain);
                          return locale === "zh"
                            ? hot.title
                            : `LeetCode #${hot.number} · ${formatHot100Topic(hot.topic, locale)}`;
                        })()}
                        {entry.reviewItem.skillId
                          ? ` · skill: ${entry.reviewItem.skillId}`
                          : ""}
                        {" · "}reps: {entry.fsrsState.reps}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        aria-label={`Mode for ${entry.card.title}`}
                        value={selectedMode}
                        onChange={(e) =>
                          setModeMap((prev) => ({
                            ...prev,
                            [entry.reviewItem.id]: e.target.value as SessionMode,
                          }))
                        }
                        className="rounded-md border border-border-subtle bg-canvas px-2 py-1 text-xs text-fg-secondary focus:border-accent-focus focus:outline-none"
                      >
                        <option value="practice">Practice</option>
                        <option value="learning">Learning</option>
                      </select>
                      <button
                        type="button"
                        disabled={launchingKey === entry.reviewItem.id}
                        onClick={() =>
                          void handleLaunch(
                            entry.card.id,
                            entry.card.type,
                            selectedMode,
                            entry.reviewItem.id,
                            entry.reviewItem.id,
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium disabled:opacity-50 transition-colors ${
                          isPrimaryDue
                            ? "bg-accent text-white hover:bg-accent-bg-hover"
                            : "border border-border-strong bg-elevated text-fg-primary hover:bg-accent hover:border-accent hover:text-white"
                        }`}
                      >
                        {launchingKey === entry.reviewItem.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Play className="h-3 w-3" />
                        )}
                        Start
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <PracticeHistory data={data} />
      </div>
    </div>
  );
}
