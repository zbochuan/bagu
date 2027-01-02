import { z } from "zod";
import { RunnerResultSchema, type CardSnapshotRecord, type SessionRecord } from "@/core/contracts";
import { independentCodingPrompt } from "@/core/content/practice-scaffolding";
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
  FsrsReviewLogRecord,
  ObservationRecord,
  PrivacyPolicy,
  ReviewItem,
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
    firstActivityAt: data.firstActivityAt,
    lastActivityAt: data.lastActivityAt,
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

type SessionVisibility = Pick<SessionRecord, "mode" | "stage" | "pausedFromStage" | "endReason">;

export function sessionReviewItem(
  session: SessionVisibility,
  snapshot: CardSnapshotRecord,
  item: ReviewItem | null,
) {
  if (!item || item.targetType !== "skill_task" || snapshot.payload.type === "bagu" ||
    canRevealSolution(session.mode, session.stage, session.endReason)) return item;
  return { ...item, successCondition: "Review the criteria after the attempt." };
}

export function sessionSnapshot(
  session: SessionVisibility,
  snapshot: CardSnapshotRecord,
) {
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
  if (!revealCode) {
    payload.solution_code = "";
    if (payload.type !== "bagu") {
      payload.prompt_markdown = independentCodingPrompt(payload);
      payload.rubric = [];
      payload.hints = [];
      payload.follow_up_prompts = [];
      // Keep identifiers for matching runner verdicts to hidden cases, without
      // publishing their inputs, expected values or diagnostic metadata.
      payload.fixtures = payload.fixtures.map(fixture => fixture.is_hidden ? {
        id: fixture.id, name: "Hidden edge case", is_hidden: true, args: [], kwargs: {},
        comparator_id: "exact_equal", comparator_config: {}, requires_torch: false,
      } : fixture);
    }
  }
  if (!revealRef) delete payload.reference_answer;
  return { ...snapshot, payload };
}

// Backups may contain incomplete state. Keep day counts when an exact delay is unavailable.
const timestamp = z.iso.datetime({ offset: true });
const reviewState = z.object({
  scheduledDays: z.number().nonnegative().nullable().catch(null),
  reps: z.number().int().nonnegative().nullable().catch(null),
  lastReview: timestamp.nullable().catch(null),
  due: timestamp.nullable().catch(null),
});

function readReviewState(json?: string) {
  if (!json) return null;
  try {
    return reviewState.safeParse(JSON.parse(json)).data ?? null;
  } catch {
    return null;
  }
}

function shortDelay(start: string | null, due: string | null): number | null {
  if (!start || !due) return null;
  const seconds = Math.round((Date.parse(due) - Date.parse(start)) / 1000);
  return seconds > 0 && seconds < 86400 ? seconds : null;
}

function savedDelay(log?: FsrsReviewLogRecord | null) {
  if (!log || log.scheduledDays >= 1 || !timestamp.safeParse(log.reviewedAt).success) return null;
  return shortDelay(log.reviewedAt, readReviewState(log.nextStateJson)?.due ?? null);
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
    const out = {} as NonNullable<UiSessionDetailData["fsrsPreview"]>;
    for (const rating of ["again", "hard", "good", "easy"] as const) {
      const { previewedAt, due, scheduledDays } = data.fsrsPreview[rating];
      out[rating] = {
        scheduledDays,
        intervalSeconds: shortDelay(previewedAt, due),
        elapsedDays: 0,
      };
    }
    fsrsPreview = out;
  }

  const latestRunInfo = extractLatestRunWithId(data.observations);
  const prior = readReviewState(data.latestReviewLog?.priorStateJson);

  return {
    session: data.session,
    card: data.card,
    snapshot: sessionSnapshot(data.session, data.snapshot),
    reviewItem: sessionReviewItem(data.session, data.snapshot, data.reviewItem),
    fsrsState: data.fsrsState,
    fsrsPreview,
    completionSummary: data.session.stage === "COMPLETED" ? {
      priorScheduledDays: prior?.scheduledDays ?? null,
      priorReps: prior?.reps ?? null,
      priorIntervalSeconds: prior && prior.reps ? shortDelay(prior.lastReview, prior.due) : null,
      nextIntervalSeconds: savedDelay(data.latestReviewLog),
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
      reviewIntervalSeconds: savedDelay(logBySession.get(entry.session.id)),
    })),
    weaknesses: data.weaknesses,
    takeaways: data.takeaways,
    fsrsLogs: data.reviewLogs,
    transferMetric: adaptTransferMetric(data.transferMetric),
    cram: data.cram,
  };
}
