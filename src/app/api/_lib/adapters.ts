import { RunnerResultSchema, type CardSnapshotRecord, type SessionRecord } from "@/core/contracts";
import { canRevealReferenceAnswer, canRevealSolution } from "@/core/session";
import type {
  CommandCenterData as AppCommandCenterData,
  HistoryData as AppHistoryData,
  SessionDetailData as AppSessionDetailData,
} from "@/application";
import type { TransferMetric as AppTransferMetric } from "@/core/assessment";
import type {
  CardRecord,
  Cheatsheet,
  FsrsRating,
  ObservationRecord,
  PrivacyPolicy,
  RunnerResult,
} from "@/core/contracts";
import type {
  CommandCenterData as UiCommandCenterData,
  HistoryData as UiHistoryData,
  SessionDetailData as UiSessionDetailData,
  TransferMetric as UiTransferMetric,
} from "@/components/lib/ui-types";

export function adaptTransferMetric(m: AppTransferMetric): UiTransferMetric {
  return {
    assessedCount: m.checkedGapsCount,
    passedCount: m.passedChecksCount,
    checkedCount: m.checkedGapsCount,
    confirmedCount: m.confirmedGapsCount,
    passRate: m.passRate,
    confirmedRate: m.checkCoverageRate,
    label: m.insufficientData ? "Insufficient data" : m.displayPassRate,
  };
}

export function adaptCommandCenter(
  data: AppCommandCenterData,
): UiCommandCenterData {
  const nowMs = Date.now();
  const dueQueue = data.dueQueue
    .filter((entry): entry is typeof entry & { card: CardRecord } => Boolean(entry.card))
    .map((entry) => {
      const dueMs = new Date(entry.fsrsState.due).getTime();
      return {
        reviewItem: entry.reviewItem,
        fsrsState: entry.fsrsState,
        card: entry.card,
        isDue: !Number.isNaN(dueMs) && dueMs <= nowMs,
        isOverdue: entry.fsrsState.reps > 0 && !Number.isNaN(dueMs) && dueMs < nowMs - 60_000,
      };
    });

  const activeCard = data.activeSession?.card ?? null;
  return {
    activeSession:
      data.activeSession && activeCard
        ? {
            session: data.activeSession.session,
            card: activeCard,
          }
        : null,
    dueQueue,
    starterCard: data.starterExercise,
    dailyPlan: data.dailyPlan,
    activity: data.activity,
    tracks: data.tracks,
    recentSessions: data.recentSessions.map((entry) => ({
      session: entry.session,
      card: {
        id: entry.session.cardId,
        slug: entry.session.cardId,
        type: entry.cardType ?? "ai_coding",
        title: entry.cardTitle,
        domain: "general",
        difficulty: "medium",
        tags: [],
        source: "seed",
        taskKey: entry.session.cardId,
        contentPath: "",
        contentRevision: 1,
        rubricRevision: 1,
        contentHash: "",
        rubricHash: "",
        fixturesHash: "",
        activeSnapshotDigest: entry.session.snapshotDigest,
        timeBudgetMin: 15,
        skillIds: [],
        cheatsheetRefs: [],
        archivedAt: null,
        compatibilityFlag: false,
        updatedAt: entry.session.updatedAt,
      },
    })),
    weaknesses: data.weaknesses,
    transferMetric: adaptTransferMetric(data.transferMetric),
    privacyPolicy: data.privacyPolicy,
    stats: {
      totalCards: data.totalActiveCards,
      dueCount: dueQueue.length,
      activeWeaknesses: data.weaknesses.filter(
        (w) => w.status === "confirmed" || w.status === "proposed",
      ).length,
      totalCompletedSessions: data.totalCompletedSessions,
      hotPassed: data.hotPassed,
    },
  };
}

function extractLatestRunWithId(observations: ObservationRecord[]): {
  result: RunnerResult | null;
  observationId: string | null;
} {
  for (let i = observations.length - 1; i >= 0; i--) {
    const obs = observations[i];
    if (!obs || obs.eventType !== "code_run" || obs.deletedAt) continue;
    try {
      const parsed = JSON.parse(obs.payloadJson);
      const result = RunnerResultSchema.safeParse(parsed.runnerResult ?? parsed.result ?? parsed);
      return result.success
        ? { result: result.data, observationId: obs.id }
        : { result: null, observationId: null };
    } catch {
      return { result: null, observationId: null };
    }
  }
  return { result: null, observationId: null };
}

export function sessionSnapshot(session: SessionRecord, snapshot: CardSnapshotRecord) {
  const revealCode = canRevealSolution(session.mode, session.stage, session.endReason);
  const revealRef = canRevealReferenceAnswer(
    snapshot.payload.type,
    session.mode,
    session.stage,
    session.endReason,
    session.pausedFromStage,
  );
  if (revealCode && revealRef) return snapshot;
  const payload = { ...snapshot.payload };
  if (!revealCode) payload.solution_code = "";
  if (!revealRef) delete payload.reference_answer;
  return { ...snapshot, payload };
}

export function adaptSessionDetail(
  data: AppSessionDetailData,
  opts: {
    privacyPolicy: PrivacyPolicy;
    vimEnabled: boolean;
    cheatsheets: Cheatsheet[];
  },
): UiSessionDetailData | null {
  if (!data.card || !data.snapshot) {
    return null;
  }

  let fsrsPreview: UiSessionDetailData["fsrsPreview"] = null;
  if (data.fsrsPreview) {
    const out = {} as Record<FsrsRating, { scheduledDays: number; elapsedDays: number }>;
    for (const rating of ["again", "hard", "good", "easy"] as const) {
      out[rating] = {
        scheduledDays: data.fsrsPreview[rating].scheduledDays,
        elapsedDays: 0,
      };
    }
    fsrsPreview = out;
  }

  const latestRunInfo = extractLatestRunWithId(data.observations);
  let priorScheduledDays: number | null = null;
  let priorReps: number | null = null;
  if (data.latestReviewLog) {
    try {
      const parsedPrior = JSON.parse(data.latestReviewLog.priorStateJson) as {
        scheduledDays?: number;
        reps?: number;
      };
      if (typeof parsedPrior.scheduledDays === "number") {
        priorScheduledDays = parsedPrior.scheduledDays;
      }
      if (typeof parsedPrior.reps === "number") {
        priorReps = parsedPrior.reps;
      }
    } catch {
      // ignore malformed prior state
    }
  }

  return {
    session: data.session,
    card: data.card,
    snapshot: sessionSnapshot(data.session, data.snapshot),
    reviewItem: data.reviewItem,
    fsrsState: data.fsrsState,
    fsrsPreview,
    completionSummary: data.session.stage === "COMPLETED" ? {
      priorScheduledDays,
      priorReps,
      nextScheduledDays: data.latestReviewLog?.scheduledDays ?? null,
      rating: data.latestReviewLog?.rating ?? null,
      queueProgress: data.queueProgress,
      nextDue: data.nextDue,
    } : null,
    observations: data.observations,
    messages: data.messages,
    assessments: data.assessments,
    debrief: data.debrief,
    latestRun: latestRunInfo.result,
    latestRunObservationId: latestRunInfo.observationId,
    weaknesses: data.weaknesses,
    takeaways: data.takeaways,
    drillMatches: data.drillMatches,
    knownSkillIds: data.knownSkillIds,
    privacyPolicy: opts.privacyPolicy,
    vimEnabled: opts.vimEnabled,
    cheatsheets: opts.cheatsheets,
  };
}

export function adaptHistory(data: AppHistoryData): UiHistoryData {
  const assessmentsBySession = new Map<string, AppHistoryData["assessments"]>();
  for (const a of data.assessments) {
    const arr = assessmentsBySession.get(a.sessionId) ?? [];
    arr.push(a);
    assessmentsBySession.set(a.sessionId, arr);
  }
  const logBySession = new Map(data.reviewLogs.map((l) => [l.sessionId, l]));

  return {
    sessions: data.sessions.map((entry) => ({
      session: entry.session,
      card: {
        id: entry.session.cardId,
        slug: entry.session.cardId,
        type: entry.cardType ?? "ai_coding",
        title: entry.cardTitle,
        domain: "general",
        difficulty: "medium",
        tags: [],
        source: "seed",
        taskKey: entry.session.cardId,
        contentPath: "",
        contentRevision: 1,
        rubricRevision: 1,
        contentHash: "",
        rubricHash: "",
        fixturesHash: "",
        activeSnapshotDigest: entry.session.snapshotDigest,
        timeBudgetMin: 15,
        skillIds: [],
        cheatsheetRefs: [],
        archivedAt: null,
        compatibilityFlag: false,
        updatedAt: entry.session.updatedAt,
      },
      assessments: assessmentsBySession.get(entry.session.id) ?? [],
      reviewLog: logBySession.get(entry.session.id) ?? null,
    })),
    weaknesses: data.weaknesses,
    takeaways: data.takeaways,
    fsrsLogs: data.reviewLogs,
    transferMetric: adaptTransferMetric(data.transferMetric),
    cram: data.cram,
  };
}
