"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2, Plus, Target, Trash2, X, Zap, History as HistoryIcon } from "lucide-react";
import { HistoryActionError, type HistoryActionFailure } from "./HistoryActionError";
import { DueReviews } from "./DueReviews";
import { rememberOrigin } from "../lib/practice-origin";
import { useLaunchScope } from "../lib/useLaunchScope";
import { CramModeView } from "./CramModeView";
import { DeleteEvidenceModal, DiscardDraftModal } from "./HistoryConfirmModals";
import { apiDelete, apiGet, apiPost } from "@/components/lib/api-client";
import { useLocale } from "@/components/lib/i18n";
import { formatSkillLabel } from "@/components/coding/evidence-labels";
import {
  cardTypeRoute,
  formatReviewInterval,
  formatShortDate,
  formatStageLabel,
  type HistoryData,
} from "@/components/lib/ui-types";
import { enrollWeaknessInQueue, launchTargetedWeaknessCheck } from "@/components/lib/weakness-actions";
import { isActiveWeaknessStatus } from "@/components/lib/weakness-helpers";
import {
  AssessmentVerdictBadge,
  CardTypeBadge,
  WeaknessStatusBadge,
} from "@/components/ui/Badges";

type ReviewFailure = HistoryActionFailure & { refreshDue?: boolean };

export function HistoryView() {
  const { locale, t } = useLocale();
  const router = useRouter();
  const [data, setData] = useState<HistoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [dueRevision, setDueRevision] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<ReviewFailure | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"history" | "cram">("history");
  const beginLaunch = useLaunchScope(activeTab);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDiscardSession, setConfirmDiscardSession] = useState<{
    id: string;
    title: string;
    version: number;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<HistoryData>("/api/history");
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load history");
    } finally {
      setFailure(null);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const loaded = !!data;
  useEffect(() => {
    if (!loaded) return;
    const id = window.location.hash.slice(1);
    if (!["weaknesses", "sessions", "due"].includes(id)) return;
    // A client transition can resolve the hash before the history request.
    const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, [loaded]);

  function beginAction() {
    setError(null);
    setFailure(null);
    setStatusMsg(null);
  }

  const handleWeaknessAction = async (
    weaknessId: string,
    action: "confirm" | "dismiss" | "create_review_item",
  ) => {
    setBusyId(weaknessId);
    beginAction();
    try {
      if (action === "create_review_item") {
        await enrollWeaknessInQueue(weaknessId);
        setDueRevision(value => value + 1);
        setStatusMsg(
          "Targeted practice added to your Due Review Queue.",
        );
      } else {
        await apiPost(`/api/weaknesses/${encodeURIComponent(weaknessId)}`, { action });
        setStatusMsg(
          action === "confirm"
            ? "Weakness confirmed. Add it to your review queue or launch Targeted Check."
            : "Weakness dismissed.",
        );
      }
      await load();
    } catch (err) {
      setFailure({ action: "weakness", cause: err, refreshDue: action === "create_review_item" });
    } finally {
      setBusyId(null);
    }
  };

  const handleTargetedCheck = async (weaknessId: string) => {
    const isCurrent = beginLaunch();
    setBusyId(`launch:${weaknessId}`);
    beginAction();
    try {
      const route = await launchTargetedWeaknessCheck(weaknessId, "/review", isCurrent);
      if (isCurrent()) router.push(route);
    } catch (err) {
      if (!isCurrent()) return;
      // Enrollment can succeed even if opening its practice session fails.
      setFailure({ action: "practice", cause: err, refreshDue: true });
      setBusyId(null);
    }
  };

  const handleDeleteEvidence = async (sessionId?: string) => {
    setBusyId(sessionId ?? "all-evidence");
    setConfirmDeleteId(null);
    beginAction();
    try {
      await apiPost("/api/evidence/delete", {
        ...(sessionId ? { sessionId } : { olderThanDays: 0 }),
        deleteFsrsHistory: false,
      });
      setStatusMsg(
        sessionId
          ? "Raw evidence deleted for session. Dependent findings marked unverifiable; FSRS history preserved."
          : "Raw evidence cleared. FSRS review history preserved.",
      );
      await load();
    } catch (err) {
      setFailure({ action: "evidence", cause: err });
    } finally {
      setBusyId(null);
    }
  };

  const handleDiscardDraft = async (sessionId: string, version: number) => {
    setBusyId(`discard:${sessionId}`);
    setConfirmDiscardSession(null);
    beginAction();
    try {
      await apiPost(`/api/sessions/${encodeURIComponent(sessionId)}/discard`, {
        expectedVersion: version,
      });
      setStatusMsg("Unfinished draft discarded. FSRS review history preserved.");
      await load();
    } catch (err) {
      setFailure({ action: "discard", cause: err });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTakeaway = async (id: string) => {
    beginAction();
    try {
      await apiDelete(`/api/takeaways?id=${encodeURIComponent(id)}`);
      setStatusMsg(locale === "zh" ? "已删除个人避坑笔记。" : "Personal takeaway removed.");
      await load();
    } catch (err) {
      setFailure({ action: "takeaway", cause: err });
    }
  };

  const drafts = data?.sessions.filter(({ session }) => session.stage !== "COMPLETED").length ?? 0;

  return (
    <div className="desk review-desk space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-5">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-fg-primary">
            {t("nav.review")}
          </h1>
          <p className="mt-1 text-sm text-fg-secondary">
            {locale==="zh"?"先复习到期题目，再针对薄弱项练习。":"Start with due reviews, then revisit weak spots."}
          </p>
        </div>
        {data && <div className="inline-flex rounded-lg border border-border-subtle bg-surface p-0.5">
          <button
            type="button"
            aria-pressed={activeTab==="history"} onClick={() => setActiveTab("history")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === "history"
                ? "bg-elevated text-fg-primary"
                : "text-fg-muted hover:text-fg-secondary"
            }`}
          >
            <HistoryIcon className="h-3.5 w-3.5" />
            {locale === "zh" ? "概览" : "Overview"}
          </button>
          <button
            type="button"
            aria-pressed={activeTab==="cram"} onClick={() => {
              if (busyId?.startsWith("launch:")) setBusyId(null);
              setActiveTab("cram");
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === "cram"
                ? "bg-accent/20 text-accent-hover"
                : "text-fg-muted hover:text-fg-secondary"
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            {locale === "zh" ? "考前冲刺" : "Cram Mode"}
          </button>
        </div>}
      </div>

      {failure && <HistoryActionError failure={failure} loading={loading} onRefresh={() => {
        if (failure.refreshDue) setDueRevision(value => value + 1);
        void load();
      }} />}

      {statusMsg ? (
        <div className="rounded-lg border border-pass/35 bg-pass/10 px-4 py-2 text-xs text-pass">
          {statusMsg}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-lg border border-fail/35 bg-fail/10 px-4 py-2 text-xs text-fail">
          {error} <button className="action" onClick={()=>void load()}>Retry</button>
        </div>
      ) : null}

      {activeTab === "history" && (
        <DueReviews revision={dueRevision} />
      )}
      {loading && !data && (
        <div role="status" className="flex items-center justify-center py-12 text-sm text-fg-muted">
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          {locale === "zh" ? "正在加载历史记录…" : "Loading history..."}
        </div>
      )}
      {data && activeTab === "cram" && (
        <CramModeView cram={data.cram} onDeleteTakeaway={handleDeleteTakeaway} />
      )}
      {data && activeTab === "history" && (
        <>
      <a className="inline-block text-accent-hover text-[13px]" href="#sessions">{locale==="zh"?"跳到历史记录":"Jump to history"}</a>
      {/* Weakness Management */}
      <section id="weaknesses" className="space-y-3">
        <h2 className="text-sm font-semibold text-fg-primary">
          {t("history.weaknessProfile")} ({data.weaknesses.length})
        </h2>
        <div className="rounded-xl border border-border-subtle bg-surface divide-y divide-border-subtle overflow-hidden">
          {data.weaknesses.length === 0 ? (
            <div className="p-6 text-center text-xs text-fg-muted">
              {t("history.noWeaknesses")}
            </div>
          ) : (
            data.weaknesses.map((w) => (
              <div
                key={w.id}
                className="flex flex-wrap items-center justify-between gap-4 px-4 py-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-fg-primary">{w.title}</span>
                    <WeaknessStatusBadge status={w.status} />
                    <span className="text-xs text-accent-cyan">
                      {formatSkillLabel(w.skillId)}
                    </span>
                  </div>
                  {w.description ? (
                    <p className="text-xs text-fg-secondary">{w.description}</p>
                  ) : null}
                  <div className="text-xs text-fg-muted">
                    {locale === "zh"
                      ? `${w.evidenceCount} 条依据 · ${w.distinctAttemptCount} 次练习 · 更新于 ${formatShortDate(w.lastSeenAt, locale)}${w.proposedReviewItemId ? " · 已加入复习队列" : ""}`
                      : `${w.evidenceCount} supporting record${w.evidenceCount === 1 ? "" : "s"} · ${w.distinctAttemptCount} attempt${w.distinctAttemptCount === 1 ? "" : "s"} · updated ${formatShortDate(w.lastSeenAt, locale)}${w.proposedReviewItemId ? " · queued in Due Review" : ""}`}
                  </div>
                </div>

                {isActiveWeaknessStatus(w.status) ? (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!w.proposedReviewItemId ? (
                      <button
                        type="button"
                        disabled={loading || busyId !== null}
                        onClick={() =>
                          void handleWeaknessAction(w.id, "create_review_item")
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-border-strong bg-elevated px-2.5 py-1 text-xs font-medium text-fg-primary hover:bg-hover disabled:opacity-50"
                      >
                        {busyId === w.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Plus className="h-3 w-3" />
                        )}
                        {w.status === "proposed" ? "Confirm & queue" : "Add to review"}
                      </button>
                    ) : (
                      <span className="rounded-md border border-pass/30 bg-pass/10 px-2 py-1 font-mono text-xs text-pass">
                        Queued
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={loading || busyId !== null}
                      onClick={() => void handleTargetedCheck(w.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-accent/40 bg-accent/15 px-2.5 py-1 text-xs font-medium text-accent-hover hover:bg-accent/25 disabled:opacity-50"
                    >
                      {busyId === `launch:${w.id}` ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Target className="h-3 w-3" />
                      )}
                      {w.status === "proposed" ? "Confirm & practice →" : "Targeted Check →"}
                    </button>
                    {w.status === "proposed" ? (
                      <button
                        type="button"
                        disabled={loading || busyId !== null}
                        onClick={() => void handleWeaknessAction(w.id, "confirm")}
                        className="inline-flex items-center gap-1 rounded-md border border-pass/40 bg-pass/10 px-2.5 py-1 text-xs font-medium text-pass hover:bg-pass/20 disabled:opacity-50"
                      >
                        <Check className="h-3 w-3" />
                        {t("history.confirm")}
                      </button>
                    ) : null}
                    {w.status === "proposed" || w.status === "confirmed" ? (
                      <button
                        type="button"
                        disabled={loading || busyId !== null}
                        onClick={() => void handleWeaknessAction(w.id, "dismiss")}
                        className="inline-flex items-center gap-1 rounded-md border border-border-strong bg-elevated px-2.5 py-1 text-xs font-medium text-fg-secondary hover:text-fg-primary disabled:opacity-50"
                      >
                        <X className="h-3 w-3" />
                        {t("history.dismiss")}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Sessions & Assessments */}
      <section id="sessions" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-fg-primary">
              {t("history.pastSessions")} ({data.sessions.length})
            </h2>
            {drafts > 0 ? (
              <span className="rounded border border-warn/35 bg-warn/10 px-1.5 py-0.5 font-mono text-xs text-warn">
                {drafts} {locale === "zh" ? "份草稿" : drafts === 1 ? "unfinished draft" : "unfinished drafts"}
              </span>
            ) : null}
          </div>
          <span className="font-mono text-xs text-fg-muted">
            {t("history.transfer")}:{" "}
            {data.transferMetric.assessedCount > 0 && data.transferMetric.passRate !== null
              ? `${Math.round(data.transferMetric.passRate * 100)}% (${data.transferMetric.passedCount}/${data.transferMetric.assessedCount})`
              : t("history.insufficientData")}
          </span>
        </div>
        {data.transferMetric.confirmedCount > 0 && (
          <p className="text-xs text-fg-secondary">
            {locale === "zh"
              ? `已检验 ${data.transferMetric.checkedCount}/${data.transferMetric.confirmedCount} 个已确认薄弱点。每项只计首次记录后，第一次独立作答且未看过答案的变式。`
              : `${data.transferMetric.checkedCount}/${data.transferMetric.confirmedCount} confirmed gaps checked. Each counts the first independent variant after the gap was recorded, excluding previously revealed solutions.`}
          </p>
        )}

        <div className="space-y-3">
          {data.sessions.length === 0 ? (
            <div className="rounded-xl border border-border-subtle bg-surface p-8 text-center text-xs text-fg-muted">
              {t("history.noSessions")}
            </div>
          ) : (
            data.sessions.map(({ session, card, assessments, reviewLog, reviewIntervalSeconds }) => (
              <div
                key={session.id}
                className="rounded-xl border border-border-subtle bg-surface p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {card ? <CardTypeBadge type={card.type} /> : null}
                    <Link
                      onClick={()=>rememberOrigin(session.id,"/review")} href={cardTypeRoute(card?.type ?? "ai_coding", session.id)}
                      className="text-sm font-semibold text-fg-primary hover:text-accent-hover"
                    >
                      {card?.title ?? session.cardId}
                    </Link>
                    <span className="rounded border border-border-subtle bg-elevated px-1.5 py-0.5 font-mono text-xs text-fg-secondary">
                      {formatStageLabel(session.stage)}
                    </span>
                    <span className="font-mono text-xs uppercase text-fg-muted">
                      {session.mode}
                    </span>
                    {reviewLog ? (
                      <span className="rounded border border-accent/35 bg-accent/10 px-1.5 py-0.5 font-mono text-xs text-accent-hover">
                        FSRS: {reviewLog.rating.toUpperCase()} (+{formatReviewInterval(reviewLog.scheduledDays, reviewIntervalSeconds, "days")})
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-fg-muted">
                      {formatShortDate(session.startedAt, locale)}
                    </span>
                    {session.stage !== "COMPLETED" ? (
                      <>
                        <Link
                          onClick={()=>rememberOrigin(session.id,"/review")} href={cardTypeRoute(card?.type ?? "ai_coding", session.id)}
                          className="rounded border border-accent/40 bg-accent/15 px-2 py-1 text-xs font-medium text-accent-hover hover:bg-accent/25"
                        >
                          {locale === "zh" ? "继续练习" : "Resume"}
                        </Link>
                        <button
                          type="button"
                          disabled={loading || busyId !== null}
                          onClick={() =>
                            setConfirmDiscardSession({
                              id: session.id,
                              title: card?.title ?? session.cardId,
                              version: session.version,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded border border-warn/35 bg-warn/10 px-2 py-1 text-xs text-warn hover:bg-warn/20 disabled:opacity-50"
                          title="Discard this unfinished draft"
                        >
                          <Trash2 className="h-3 w-3" />
                          {locale === "zh" ? "丢弃草稿" : "Discard Draft"}
                        </button>
                      </>
                    ) : null}
                    <button
                      type="button"
                      disabled={loading || busyId !== null}
                      onClick={() => setConfirmDeleteId(session.id)}
                      className="inline-flex items-center gap-1 rounded border border-border-subtle bg-canvas px-2 py-1 text-xs text-fg-muted hover:border-fail/40 hover:text-fail"
                      title="Delete raw evidence for this session (preserves FSRS history)"
                    >
                      <Trash2 className="h-3 w-3" />
                      {t("history.evidence")}
                    </button>
                  </div>
                </div>

                {assessments.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-border-subtle">
                    {assessments.map((a) => (
                      <div
                        key={a.id}
                        className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-canvas px-2 py-1 text-xs"
                        title={a.rationale}
                      >
                        <span className="text-fg-secondary">{formatSkillLabel(a.criterionId)}</span>
                        <AssessmentVerdictBadge verdict={a.verdict} />
                        {a.evidenceInvalidated ? (
                          <span className="font-mono text-xs text-warn" title="Raw evidence deleted">
                            {locale === "zh" ? "待复核" : "UNVERIFIED"}
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      </section>
        </>
      )}

      <DiscardDraftModal
        target={confirmDiscardSession}
        onCancel={() => setConfirmDiscardSession(null)}
        onConfirm={(id, version) => void handleDiscardDraft(id, version)}
      />

      <DeleteEvidenceModal
        targetId={confirmDeleteId}
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={(sessionId) => void handleDeleteEvidence(sessionId)}
      />
    </div>
  );
}
