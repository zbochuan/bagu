import { hot100 } from "@/core/hot100";
import type { AssessmentRecord } from "@/core/contracts";
import { canRevealSolution, computeCrashRecoveryState } from "@/core/session";
import { computeTransferMetric, type TransferCheckRecord } from "@/core/assessment";
import { buildCramSheet } from "@/core/cram";
import { buildDailyPlan, orderDueQueue, selectStarterExercise } from "@/core/scheduling";
import type { RepositoryBundle } from "@/core/ports";
import { ApplicationError } from "./errors";
import type {
  BaguApplication,
  CardDetailData,
  CommandCenterData,
  CommandCenterOptions,
  HistoryData,
  SessionDetailData,
} from "./types";
import { type ApplicationContext, safeParseDebrief } from "./context";
import {
  resolveDrillMatchesForSkills,
  scopeSnapshotForReviewItem,
} from "./weakness-enrollment";

async function computeWorkspaceTransferMetric(
  repos: RepositoryBundle,
): Promise<ReturnType<typeof computeTransferMetric>> {
  const confirmed = await repos.weaknesses.list({
    statuses: ["confirmed", "improving", "resolved"],
  });
  const records: TransferCheckRecord[] = [];

  for (const w of confirmed) {
    const skillAssessments = await repos.assessments.listBySkillId(w.skillId);
    const supportingIds = new Set(w.supportingAssessmentIds);
    const later = skillAssessments
      .filter((a) => a.createdAt > w.firstSeenAt && !supportingIds.has(a.id))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    let firstEligible: TransferCheckRecord["firstEligibleAttempt"] = null;
    for (const a of later) {
      const sess = await repos.sessions.findById(a.sessionId);
      if (!sess) continue;
      const obs = await repos.observations.listBySessionId(sess.id);
      const hadHints = obs.some((o) => o.eventType === "hint_request");
      const hadLookups = obs.some((o) => o.eventType === "syntax_lookup");
      const isDifferentVariant = sess.cardId !== w.taskKey && a.cardId !== w.taskKey;
      firstEligible = {
        variantCardId: sess.cardId,
        isDifferentVariant,
        hadHints,
        hadLookups,
        hadAutocomplete: sess.assistLevel === "L1",
        solutionExposed: sess.solutionExposed,
        verdict: a.verdict,
        evidenceInvalidated: a.evidenceInvalidated,
      };
      break;
    }

    records.push({
      skillId: w.skillId,
      confirmedAt: w.firstSeenAt,
      firstEligibleAttempt: firstEligible,
    });
  }

  return computeTransferMetric(records);
}

export function workspaceQueries(deps: ApplicationContext): Pick<BaguApplication,
  "passedCardIds" | "listActiveDrafts" | "getCommandCenter" | "getSessionDetail" | "listCards" | "getCardDetail" | "getHistory" | "getSettings"
> {
  const { repos, fsrs, clock, requireSession } = deps;

  return {
    passedCardIds: () => repos.sessions.passedCardIds(),
    listActiveDrafts: () => repos.sessions.listActive(),
    async getCommandCenter(options?: CommandCenterOptions): Promise<CommandCenterData> {
      const nowIso = clock.nowIso();
      const [
        passedIds,
        completedPracticeIds,
        reviewedIds,
        totalCompletedSessions,
        drafts,
        activity,
        dueRaw,
        allCards,
        recentSessionsRaw,
        weaknesses,
        settings,
        transferMetric,
      ] = await Promise.all([
        repos.sessions.passedCardIds(),
        repos.sessions.completedPracticeCardIds(),
        repos.reviewItems.reviewedCardIds(),
        repos.sessions.countCompleted(),
        repos.sessions.listActive(),
        repos.sessions.activitySince(new Date(Date.parse(nowIso) - 8 * 86400000).toISOString()),
        repos.reviewItems.listDue(nowIso),
        repos.cards.list(),
        repos.sessions.listRecent(10),
        repos.weaknesses.list({
          statuses: ["proposed", "confirmed", "improving"],
        }),
        repos.settings.get(),
        computeWorkspaceTransferMetric(repos),
      ]);

      const cardById = new Map(allCards.map((c) => [c.id, c]));

      let activeSession: CommandCenterData["activeSession"] = null;
      const activeSessionRow = drafts[0];
      if (activeSessionRow) {
        const card = cardById.get(activeSessionRow.cardId) ?? null;
        const recovery = computeCrashRecoveryState(
          activeSessionRow,
          card?.type ?? "ai_coding",
        );
        activeSession = {
          session: activeSessionRow,
          card,
          clearedStaleOperationId: recovery.clearedStaleOperationId,
        };
      }

      const dueQueue = orderDueQueue(
        dueRaw.map((row) => ({
          reviewItem: row,
          fsrsState: row.fsrsState,
          card: cardById.get(row.cardId) ?? null,
        })),
      );

      const starterExercise =
        dueQueue.length === 0 ? selectStarterExercise(allCards, passedIds) : null;

      const practicedCardIds = Array.from(
        new Set([...passedIds, ...completedPracticeIds, ...reviewedIds]),
      );

      const dailyPlan = buildDailyPlan({
        budgetMinutes: options?.budgetMinutes,
        dueQueue,
        weaknesses,
        cards: allCards,
        passedIds: practicedCardIds,
        deferredIds: options?.excludeIds,
      });

      await Promise.all(dailyPlan.tasks.map(async task => {
        const candidates = drafts.filter(d => d.cardId === task.card.id && d.mode === "practice" && !d.parentSessionId);
        if (!candidates.length) return;
        const whole = task.reviewItemId ? null : await repos.reviewItems.findActiveByTaskKey(task.card.taskKey);
        const target = task.reviewItemId ?? (whole?.cardId === task.card.id ? whole.id : null);
        task.draftId = candidates.find(d => d.reviewItemId === target)?.id;
      }));
      const passed = new Set(passedIds);
      const track = (tab: string, label: string, cards: typeof allCards) => ({
        tab, label, total: cards.length, passed: cards.filter(c => passed.has(c.id)).length,
      });
      return {
        activity,
        tracks: [
          track("python-course", "Python 2h Course", allCards.filter(c => c.type === "syntax_drill" && c.domain === "python_basics")),
          track("algorithms", "LeetCode Hot 100", allCards.filter(c => hot100.has(c.id))),
          track("ai-coding", "AI Coding", allCards.filter(c => c.type === "ai_coding")),
        ],
        activeSession,
        dueQueue,
        starterExercise,
        dailyPlan,
        recentSessions: recentSessionsRaw.map((s) => ({
          session: s,
          cardTitle: cardById.get(s.cardId)?.title ?? s.cardId,
          cardType: cardById.get(s.cardId)?.type ?? null,
        })),
        weaknesses,
        transferMetric,
        privacyPolicy: settings.privacyPolicy,
        totalActiveCards: allCards.length,
        totalCompletedSessions,
        hotPassed: passedIds.filter(id => hot100.has(id) && cardById.has(id)).length,
      };
    },

    async getSessionDetail(sessionId: string): Promise<SessionDetailData> {
      const session = await requireSession(sessionId);
      const [card, snapshot, observations, messages, assessments] =
        await Promise.all([
          repos.cards.findById(session.cardId),
          repos.snapshots.findByDigest(session.snapshotDigest),
          repos.observations.listBySessionId(session.id),
          repos.messages.listBySessionId(session.id),
          repos.assessments.listBySessionId(session.id),
        ]);

      const reviewItem = session.reviewItemId
        ? await repos.reviewItems.findById(session.reviewItemId)
        : null;
      const fsrsState = session.reviewItemId
        ? await repos.fsrs.getState(session.reviewItemId)
        : null;
      const latestReviewLog =
        session.stage === "COMPLETED" && session.reviewItemId
          ? await repos.fsrs.findLogBySessionAndItem(session.id, session.reviewItemId)
          : null;

      let fsrsPreview: SessionDetailData["fsrsPreview"] = null;
      if (session.mode === "practice" && fsrsState) {
        const preview = fsrs.previewRatings(fsrsState, clock.now());
        fsrsPreview = {
          again: {
            due: preview.again.nextState.due,
            scheduledDays: preview.again.scheduledDays,
          },
          hard: {
            due: preview.hard.nextState.due,
            scheduledDays: preview.hard.scheduledDays,
          },
          good: {
            due: preview.good.nextState.due,
            scheduledDays: preview.good.scheduledDays,
          },
          easy: {
            due: preview.easy.nextState.due,
            scheduledDays: preview.easy.scheduledDays,
          },
        };
      }

      const recovery = computeCrashRecoveryState(
        session,
        card?.type ?? "ai_coding",
      );
      const debrief = safeParseDebrief(session.debriefSummaryJson);
      // Older completed sessions may have cached a pre-confirmation summary.
      if (debrief && session.stage === "COMPLETED" && assessments.length) {
        const corrected = assessments.some((row) =>
          row.evaluatorType === "manual" && !debrief.assessments.some((a) => a.id === row.id)
        );
        debrief.assessments = assessments;
        debrief.requiredUnassessedIds = assessments
          .filter((a) => a.required && a.verdict === "unassessed")
          .map((a) => a.criterionId);
        debrief.coverageComplete = !debrief.requiredUnassessedIds.length;
        if (corrected) {
          debrief.evaluatorType = "manual";
          debrief.warnings = debrief.warnings.filter(w => !w.startsWith("Incomplete rubric coverage:"));
          debrief.interviewFeedback.reasoning = debrief.coverageComplete
            ? "All required rubric criteria have been reviewed."
            : `Required criteria awaiting review: ${debrief.requiredUnassessedIds.join(", ")}.`;
        }
      }
      const revealAllowed = canRevealSolution(
        session.mode,
        session.stage,
        session.endReason,
      );

      const scopedSnapshot = snapshot
        ? scopeSnapshotForReviewItem(snapshot, reviewItem)
        : null;
      const sessionSkillIds = new Set<string>([
        ...(card?.skillIds ?? []),
        ...(snapshot?.payload.rubric.map((r) => r.skill_id) ?? []),
        ...(scopedSnapshot?.payload.rubric.map((r) => r.skill_id) ?? []),
        ...(debrief?.proposedWeaknesses.map((pw) => pw.skillId) ?? []),
        ...(debrief?.weaknessTransitions?.map((wt) => wt.skillId) ?? []),
        ...(reviewItem?.skillId ? [reviewItem.skillId] : []),
      ]);
      const [allWeaknesses, allCards, allSkills, cardTakeaways] = await Promise.all([
        repos.weaknesses.list(),
        repos.cards.list(),
        repos.skills.list(),
        repos.takeaways.list({ cardId: session.cardId }),
      ]);
      const weaknesses = allWeaknesses.filter(
        (w) =>
          sessionSkillIds.has(w.skillId) || w.latestSessionId === session.id,
      );
      const drillMatches = resolveDrillMatchesForSkills(
        allCards,
        sessionSkillIds,
      );
      const knownSkillIds = allSkills.map((s) => s.id);

      let queueProgress: SessionDetailData["queueProgress"] = null;
      let nextDue: SessionDetailData["nextDue"] = null;
      if (session.stage === "COMPLETED") {
        const now = clock.now();
        const nowIso = now.toISOString();
        const startOfDay = new Date(now);
        startOfDay.setHours(0, 0, 0, 0);
        const [completedToday, dueRaw] = await Promise.all([
          repos.sessions.countCompletedSince(startOfDay.toISOString()),
          repos.reviewItems.listDue(nowIso),
        ]);
        const cardById = new Map(allCards.map((c) => [c.id, c]));
        const orderedDue = orderDueQueue(
          dueRaw.map((row) => ({
            reviewItem: row,
            fsrsState: row.fsrsState,
            card: cardById.get(row.cardId) ?? null,
          })),
        ).filter((entry) => entry.card !== null && entry.reviewItem.id !== session.reviewItemId);
        const dueRemaining = orderedDue.length;
        queueProgress = {
          completedToday,
          dueRemaining,
          totalToday: completedToday + dueRemaining,
        };
        const firstDue = orderedDue[0];
        if (firstDue && firstDue.card) {
          const dueMs = new Date(firstDue.fsrsState.due).getTime();
          const nowMs = now.getTime();
          nextDue = {
            reviewItemId: firstDue.reviewItem.id,
            cardId: firstDue.card.id,
            cardTitle: firstDue.card.title,
            cardType: firstDue.card.type,
            prompt: firstDue.reviewItem.prompt,
            targetType: firstDue.reviewItem.targetType,
            isOverdue: firstDue.fsrsState.reps > 0 && !Number.isNaN(dueMs) && dueMs < nowMs - 60_000,
          };
        }
      }

      return {
        session,
        card,
        snapshot: scopedSnapshot,
        reviewItem,
        fsrsState,
        fsrsPreview,
        latestReviewLog,
        queueProgress,
        nextDue,
        observations,
        messages,
        assessments,
        debrief,
        weaknesses,
        takeaways: cardTakeaways,
        drillMatches,
        knownSkillIds,
        solutionCodeVisible: revealAllowed
          ? scopedSnapshot?.payload.solution_code ?? null
          : null,
        clearedStaleOperationId: recovery.clearedStaleOperationId,
      };
    },

    async listCards(filter) {
      return repos.cards.list(filter);
    },

    async getCardDetail(cardId: string): Promise<CardDetailData> {
      const card = await repos.cards.findById(cardId);
      if (!card) {
        throw new ApplicationError("NOT_FOUND", `Card "${cardId}" not found.`);
      }
      const [activeSnapshot, reviewItems, recentSessions] = await Promise.all([
        repos.snapshots.findByDigest(card.activeSnapshotDigest),
        repos.reviewItems.listByCardId(card.id),
        repos.sessions.listByCardId(card.id),
      ]);
      return {
        card,
        activeSnapshot,
        reviewItems,
        recentSessions,
      };
    },

    async getHistory(options?: { limit?: number }): Promise<HistoryData> {
      const limit = options?.limit ?? 50;
      const [
        sessions,
        allCards,
        weaknesses,
        reviewLogs,
        hardReviewLogs,
        allReviewItems,
        allAssessments,
        syntaxLookupObs,
        takeaways,
        transferMetric,
      ] = await Promise.all([
        repos.sessions.listRecent(limit),
        repos.cards.list({ includeArchived: true }),
        repos.weaknesses.list(),
        repos.fsrs.listLogs({ limit: limit * 2 }),
        repos.fsrs.listLogsByRatings(["again", "hard"]),
        repos.reviewItems.listAll(),
        repos.assessments.listAll(),
        repos.observations.listByEventType("syntax_lookup"),
        repos.takeaways.list(),
        computeWorkspaceTransferMetric(repos),
      ]);
      const cardById = new Map(allCards.map((c) => [c.id, c]));
      const assessments: AssessmentRecord[] = [];
      const enrichedSessions: HistoryData["sessions"] = [];

      for (const s of sessions) {
        const list = await repos.assessments.listBySessionId(s.id);
        assessments.push(...list);
        enrichedSessions.push({
          session: s,
          cardTitle: cardById.get(s.cardId)?.title ?? s.cardId,
          cardType: cardById.get(s.cardId)?.type ?? null,
          assessmentsCount: list.length,
          hasInvalidatedEvidence: list.some((a) => a.evidenceInvalidated),
        });
      }

      // Resolve historical criterion titles against each assessed session's frozen snapshot.
      const sessionCriterionTitles = new Map<string, string>();
      const criterionTitles = new Map<string, string>();
      const weakAssessments = allAssessments.filter(
        (a) => a.verdict === "partial" || a.verdict === "fail",
      );
      const snapshotRubricCache = new Map<string, Map<string, string>>();
      const getRubricTitles = async (digest: string) => {
        const cached = snapshotRubricCache.get(digest);
        if (cached) return cached;
        const snap = await repos.snapshots.findByDigest(digest);
        const map = new Map<string, string>();
        if (snap) {
          for (const crit of snap.payload.rubric) {
            map.set(crit.id, crit.title);
          }
        }
        snapshotRubricCache.set(digest, map);
        return map;
      };

      const weakSessionIds = new Set(weakAssessments.map((a) => a.sessionId));
      const sessionById = new Map<string, { snapshotDigest: string }>();
      for (const sessionId of weakSessionIds) {
        const sess = await repos.sessions.findById(sessionId);
        if (sess) sessionById.set(sessionId, { snapshotDigest: sess.snapshotDigest });
      }
      for (const a of weakAssessments) {
        const sessInfo = sessionById.get(a.sessionId);
        if (sessInfo) {
          const titles = await getRubricTitles(sessInfo.snapshotDigest);
          const title = titles.get(a.criterionId);
          if (title) {
            sessionCriterionTitles.set(`${a.sessionId}::${a.criterionId}`, title);
          }
        }
        if (!criterionTitles.has(`${a.cardId}::${a.criterionId}`)) {
          const card = cardById.get(a.cardId);
          if (card) {
            const titles = await getRubricTitles(card.activeSnapshotDigest);
            const title = titles.get(a.criterionId);
            if (title) criterionTitles.set(`${a.cardId}::${a.criterionId}`, title);
          }
        }
      }

      const cram = buildCramSheet({
        generatedAt: clock.nowIso(),
        cards: allCards,
        reviewItems: allReviewItems,
        reviewLogs: hardReviewLogs,
        assessments: allAssessments,
        observations: syntaxLookupObs,
        takeaways,
        criterionTitles,
        sessionCriterionTitles,
      });

      return {
        sessions: enrichedSessions,
        assessments,
        weaknesses,
        takeaways,
        reviewLogs,
        transferMetric,
        cram,
      };
    },

    async getSettings() {
      return repos.settings.get();
    },
  };
}
