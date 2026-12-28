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
import type { SessionMode } from "@/core/contracts";
import { apiGet, apiPost } from "@/components/lib/api-client";
import {
  cardTypeRoute,
  formatRelativeDue,
  formatShortDate,
  formatStageLabel,
  type CommandCenterData,
} from "@/components/lib/ui-types";
import { CardTypeBadge, DifficultyBadge } from "@/components/ui/Badges";
import { usePrivacyPolicy } from "@/components/layout/AppShell";

import { PracticeHistory } from "./PracticeHistory";
export function CommandCenterView() {
  const router = useRouter();
  const { setPrivacyPolicy } = usePrivacyPolicy();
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
          <div className="font-mono text-[11px] uppercase tracking-widest text-accent-cyan mb-1">
            Daily Mission Control
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-fg-primary">
            Command Center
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
            Sync Content
          </button>
          <Link
            href="/coding"
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover transition-colors"
          >
            Open Coding Arena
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
              <span className="font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
                Active Session Draft
              </span>
              <span className="rounded border border-border-strong bg-surface/80 px-1.5 py-0.5 font-mono text-[10px] text-fg-secondary">
                {formatStageLabel(data.activeSession.session.stage)}
              </span>
              <span className="rounded border border-border-strong bg-surface/80 px-1.5 py-0.5 font-mono text-[10px] uppercase text-fg-secondary">
                {data.activeSession.session.mode}
              </span>
            </div>
            <h2 className="text-base font-semibold text-fg-primary">
              {data.activeSession.card.title}
            </h2>
            <p className="font-mono text-[11px] text-fg-secondary">
              Last checkpoint {formatShortDate(data.activeSession.session.updatedAt)} · v
              {data.activeSession.session.version}
            </p>
          </div>
          <Link
            href={cardTypeRoute(
              data.activeSession.card.type,
              data.activeSession.session.id,
            )}
            className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover transition-colors"
          >
            <Play className="h-3.5 w-3.5" />
            Resume Draft
          </Link>
        </div>
      ) : null}

      {/* Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-fg-muted mb-2">
            <span>Due Today</span>
            <Clock className="h-3.5 w-3.5 text-accent-cyan" />
          </div>
          <div className="font-mono text-2xl font-semibold text-fg-primary">
            {data?.stats.dueCount ?? 0}
          </div>
          <div className="mt-1 font-mono text-[10px] text-fg-muted">
            of {data?.stats.totalCards ?? 0} indexed cards
          </div>
        </div>

        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-fg-muted mb-2">
            <span>Transfer Metric</span>
            <Target className="h-3.5 w-3.5 text-pass" />
          </div>
          <div className="font-mono text-lg font-semibold text-fg-primary leading-8">
            {data && data.transferMetric.assessedCount > 0 && data.transferMetric.passRate !== null
              ? `${Math.round(data.transferMetric.passRate * 100)}%`
              : "Insufficient data"}
          </div>
          <div className="mt-1 font-mono text-[10px] text-fg-muted">
            {data
              ? `${data.transferMetric.passedCount}/${data.transferMetric.assessedCount} assessed · ${data.transferMetric.confirmedCount}/${data.transferMetric.checkedCount} confirmed`
              : "0/0 assessed"}
          </div>
        </div>

        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-fg-muted mb-2">
            <span>Active Weaknesses</span>
            <AlertTriangle className="h-3.5 w-3.5 text-warn" />
          </div>
          <div className="font-mono text-2xl font-semibold text-fg-primary">
            {data?.stats.activeWeaknesses ?? 0}
          </div>
          <div className="mt-1 font-mono text-[10px] text-fg-muted">
            confirmed or proposed
          </div>
        </div>

        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-fg-muted mb-2">
            <span>Completed Runs</span>
            <Activity className="h-3.5 w-3.5 text-accent-hover" />
          </div>
          <div className="font-mono text-2xl font-semibold text-fg-primary">
            {data?.stats.totalCompletedSessions ?? 0}
          </div>
          <div className="mt-1 font-mono text-[10px] text-fg-muted">
            full-journey telemetry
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
              Due Review Queue
            </h2>
            <span className="font-mono text-[11px] text-fg-muted">
              Sorted by FSRS due timestamp
            </span>
          </div>

          {!data || data.dueQueue.length === 0 ? (
            <div className="rounded-xl border border-border-subtle bg-surface p-6 space-y-4">
              <div className="flex items-start gap-3">
                <Sparkles className="h-5 w-5 text-accent-cyan shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-fg-primary">
                    Queue is clear
                  </h3>
                  <p className="mt-1 text-xs text-fg-secondary leading-relaxed">
                    {data?.starterCard
                      ? "Launch the recommended starter exercise below, or sync new Markdown cards from content/."
                      : "No cards indexed yet. Click Sync Content to load the curated AI interview seed pack."}
                  </p>
                </div>
              </div>

              {data?.starterCard ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-strong bg-elevated/60 p-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <CardTypeBadge type={data.starterCard.type} />
                      <DifficultyBadge difficulty={data.starterCard.difficulty} />
                      <span className="font-mono text-[10px] text-accent-cyan">
                        STARTER
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-fg-primary">
                      {data.starterCard.title}
                    </div>
                    <div className="font-mono text-[11px] text-fg-muted">
                      {data.starterCard.id}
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
                      className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
                    >
                      {launchingKey === "starter" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      Launch Starter
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSync()}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                  Sync Seed Pack
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface overflow-hidden">
              {data.dueQueue.map((entry) => {
                const selectedMode = modeMap[entry.reviewItem.id] ?? "practice";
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
                          <span className="rounded border border-warn/35 bg-warn/10 px-1.5 py-0.5 font-mono text-[10px] text-warn">
                            SKILL TASK
                          </span>
                        ) : null}
                        <span
                          className={`font-mono text-[10px] ${
                            entry.isOverdue ? "text-fail" : "text-accent-cyan"
                          }`}
                        >
                          {formatRelativeDue(entry.fsrsState.due)}
                        </span>
                      </div>
                      <div className="truncate text-sm font-medium text-fg-primary">
                        {entry.reviewItem.targetType === "skill_task"
                          ? entry.reviewItem.prompt
                          : entry.card.title}
                      </div>
                      <div className="font-mono text-[11px] text-fg-muted">
                        {entry.card.id}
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
                        className="rounded-md border border-border-subtle bg-canvas px-2 py-1 text-xs text-fg-secondary focus:border-accent focus:outline-none"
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
                        className="inline-flex items-center gap-1 rounded-md border border-border-strong bg-elevated px-2.5 py-1 text-xs font-medium text-fg-primary hover:bg-accent hover:border-accent hover:text-white disabled:opacity-50 transition-colors"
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
