import { assessmentDraft, isCodingQuestion } from "@/core/session/coding-question";
import type {
  AssessmentRecord,
  CompletionResult,
  FsrsReviewLogRecord,
  FsrsStateRecord,
  ObservationRecord,
  ReviewItem,
  SessionRecord,
  WeaknessEnrollment,
  WeaknessItemRecord,
  WeaknessTransition,
} from "@/core/contracts";
import { assertTransition, validateCommandGuard } from "@/core/session";
import {
  applyIndependentPassToWeakness,
  assessmentAssistLevel, assistanceFlags, differentTask, skillVerdict,
  applyWeaknessCandidate,
  buildStaticRubricDebrief,
  extractWeaknessCandidatesFromSession,
} from "@/core/assessment";
import { evaluateRatingPolicy } from "@/core/scheduling";
import type { FsrsPort, RepositoryBundle } from "@/core/ports";
import { ApplicationError } from "./errors";
import type { BaguApplication, CompleteSessionInput } from "./types";
import {
  type ApplicationContext,
  collectUserAnswers,
  mapDomainError,
  extractAssistanceList,
  extractLatestRunVerdict,
  safeParseDebrief,
} from "./context";
import {
  assertSkillExistsInTxn,
  ensureTargetedReviewItemInTxn,
  scopeSnapshotForReviewItem,
} from "./weakness-enrollment";

async function updateWeaknessesFromSessionInTxn(params: {
  repos: RepositoryBundle;
  session: SessionRecord;
  assessments: AssessmentRecord[];
  observations: ObservationRecord[];
  retryAfterReveal: boolean;
  reviewItem: ReviewItem | null;
  enrollWeaknesses?: readonly WeaknessEnrollment[];
  fsrs: FsrsPort;
  now: Date;
  nowIso: string;
  nextId: (prefix: string) => string;
}): Promise<WeaknessTransition[]> {
  const {
    repos,
    session,
    assessments,
    observations,
    reviewItem,
    enrollWeaknesses,
    fsrs,
    now,
    nowIso,
    nextId,
  } = params;

  const transitions = new Map<string, WeaknessTransition>();
  const recordTransition = (entry: WeaknessTransition) => {
    const prev = transitions.get(entry.skillId);
    if (!prev) {
      transitions.set(entry.skillId, entry);
      return;
    }
    transitions.set(entry.skillId, {
      ...entry,
      previousStatus: prev.previousStatus,
      enrolled: prev.enrolled || entry.enrolled,
      reviewItemId: entry.reviewItemId ?? prev.reviewItemId,
      targetCardId: entry.targetCardId ?? prev.targetCardId,
      targetCardTitle: entry.targetCardTitle ?? prev.targetCardTitle,
      targetCardType: entry.targetCardType ?? prev.targetCardType,
    });
  };

  const hadAssistance = params.retryAfterReveal || session.mode !== "practice" ||
    Object.values(assistanceFlags(session, observations)).some(Boolean);

  const card = await repos.cards.findById(session.cardId);
  const candidates = extractWeaknessCandidatesFromSession({
    assessments,
    observations,
    defaultTaskKey: card?.taskKey ?? session.cardId,
    solutionExposed: session.solutionExposed,
    hadAssistance,
  });

  for (const candidate of candidates) {
    const existing = await repos.weaknesses.findBySkillId(candidate.skillId);
    const isTargetedCheckForSkill =
      reviewItem !== null &&
      reviewItem.targetType === "skill_task" &&
      reviewItem.skillId === candidate.skillId;

    const updated = applyWeaknessCandidate({
      existing,
      candidate,
      sessionId: session.id,
      isTargetedCheckForSkill,
      nowIso,
      nextId,
    });

    if (existing?.status !== "dismissed") {
      await repos.weaknesses.upsert(updated);
      if (!existing || existing.status !== updated.status) {
        recordTransition({
          weaknessId: updated.id,
          skillId: updated.skillId,
          title: updated.title,
          previousStatus: existing?.status ?? null,
          nextStatus: updated.status,
          reviewItemId: updated.proposedReviewItemId,
          targetCardId: null,
          targetCardTitle: null,
          targetCardType: null,
          enrolled: false,
        });
      }
    }
  }

  // Handle independent passes advancing confirmed -> improving -> resolved
  if (!hadAssistance) {
    for (const [skillId, rows] of Map.groupBy(assessments, a => a.skillId)) {
      if (skillVerdict(rows) !== "pass") continue;
      const existing = await repos.weaknesses.findBySkillId(skillId);
      if (!existing) continue;
      if (existing.status !== "confirmed" && existing.status !== "improving") {
        continue;
      }
      const isDifferentVariant =
        existing.latestSessionId !== session.id &&
        differentTask(existing.taskKey, card?.taskKey ?? session.cardId);
      const updated = applyIndependentPassToWeakness(
        existing,
        isDifferentVariant,
        session.id,
        nowIso,
      );
      await repos.weaknesses.upsert(updated);
      if (updated.status !== existing.status) {
        recordTransition({
          weaknessId: updated.id,
          skillId: updated.skillId,
          title: updated.title,
          previousStatus: existing.status,
          nextStatus: updated.status,
          reviewItemId: updated.proposedReviewItemId,
          targetCardId: null,
          targetCardTitle: null,
          targetCardType: null,
          enrolled: false,
        });
      }
    }
  }

  // User-selected 1-click atomic enrollments from DebriefPanel
  if (enrollWeaknesses?.length) {
    const seen = new Set<string>();
    for (const req of enrollWeaknesses) {
      if (seen.has(req.skillId)) continue;
      seen.add(req.skillId);
      await assertSkillExistsInTxn(repos, req.skillId);

      let weakness = await repos.weaknesses.findBySkillId(req.skillId);
      let createdFresh = false;
      if (weakness?.status === "dismissed") {
        throw new ApplicationError(
          "CONFLICT",
          `Skill "${req.skillId}" was dismissed in History and cannot be enrolled automatically.`,
        );
      }

      if (!weakness) {
        createdFresh = true;
        weakness = {
          id: nextId("weak"),
          skillId: req.skillId,
          taskKey: card?.taskKey ?? session.cardId,
          title: req.title,
          description: req.prompt ?? `Enrolled from debrief on ${session.cardId}.`,
          status: "proposed",
          evidenceCount: 1,
          distinctAttemptCount: 1,
          severityScore: 0.5,
          latestSessionId: session.id,
          supportingAssessmentIds: assessments
            .filter(
              (a) =>
                a.skillId === req.skillId &&
                (a.verdict === "fail" || a.verdict === "partial"),
            )
            .map((a) => a.id),
          proposedReviewItemId: null,
          firstSeenAt: nowIso,
          lastSeenAt: nowIso,
          updatedAt: nowIso,
        } satisfies WeaknessItemRecord;
        await repos.weaknesses.upsert(weakness);
      }

      const enrolled = await ensureTargetedReviewItemInTxn({
        txRepos: repos,
        weakness,
        fsrs,
        now,
        nowIso,
        nextId,
        prompt: req.prompt,
        successCondition: req.successCondition,
        targetCardId: req.targetCardId,
      });

      recordTransition({
        weaknessId: enrolled.weakness.id,
        skillId: enrolled.weakness.skillId,
        title: enrolled.weakness.title,
        previousStatus: createdFresh ? null : enrolled.previousStatus,
        nextStatus: enrolled.weakness.status,
        reviewItemId: enrolled.reviewItem.id,
        targetCardId: enrolled.targetCard?.id ?? enrolled.reviewItem.cardId,
        targetCardTitle: enrolled.targetCard?.title ?? null,
        targetCardType: enrolled.targetCard?.type ?? null,
        enrolled: true,
      });
    }
  }

  return Array.from(transitions.values());
}

export function completionCommands(deps: ApplicationContext): Pick<BaguApplication,
  "completeSession"
> {
  const { unitOfWork, fsrs, clock, ids, requireSession, requireSnapshot, saveUpdatedSession } = deps;

  return {
    async completeSession(
      input: CompleteSessionInput,
    ): Promise<CompletionResult> {
      try {
        return await unitOfWork.runInTransaction(async (txRepos) => {
          const current = await requireSession(input.sessionId, txRepos);
          const existingLog = current.reviewItemId
            ? await txRepos.fsrs.findLogBySessionAndItem(
                current.id,
                current.reviewItemId,
              )
            : null;
          const currentFsrsState = current.reviewItemId
            ? await txRepos.fsrs.getState(current.reviewItemId)
            : null;

          // Idempotent duplicate confirmation handling (ADR-0005 §3.3)
          if (current.stage === "COMPLETED") {
            if (
              input.rating !== current.userFinalRating &&
              !(input.rating === null && current.userFinalRating === null)
            ) {
              throw new ApplicationError(
                "CONFLICT",
                `Session "${current.id}" is already completed with rating "${current.userFinalRating}". Conflicting rating "${input.rating}" requires reconciliation.`,
              );
            }
            return {
              session: current,
              alreadyCompleted: true,
              reviewLog: existingLog,
              fsrsState: currentFsrsState,
              assessmentsSaved: 0,
              weaknessTransitions:
                safeParseDebrief(current.debriefSummaryJson)
                  ?.weaknessTransitions ?? [],
            };
          }

          validateCommandGuard({
            session: current,
            expectedVersion: input.expectedSessionVersion,
          });

          // Study sessions can finish from an open checklist. Build the static
          // debrief in this transaction without requiring an evaluator request.
          if (current.mode === "learning" && current.stage !== "PAUSED") {
            assertTransition(current.stage, "DEBRIEF");
            assertTransition("DEBRIEF", "COMPLETED");
          } else {
            assertTransition(current.stage, "COMPLETED");
          }

          // Check rating policy BEFORE mutating anything
          const ratingDecision = evaluateRatingPolicy({
            mode: current.mode,
            targetReviewItemId: current.reviewItemId,
            requestedRating: input.rating,
            solutionExposed: current.solutionExposed,
          });

          if (ratingDecision.rejectedReason) {
            throw new ApplicationError(
              current.mode === "learning" ? "MODE_FORBIDDEN" : "VALIDATION_ERROR",
              ratingDecision.rejectedReason,
            );
          }

          if (current.mode === "learning" && input.enrollWeaknesses?.length) {
            throw new ApplicationError(
              "MODE_FORBIDDEN",
              "Learning mode cannot enroll FSRS-scheduled review items during completion. Finish the session first, then queue targeted drills separately.",
            );
          }

          let reviewItem: ReviewItem | null = null;
          if (current.reviewItemId) {
            reviewItem = await txRepos.reviewItems.findById(current.reviewItemId);
            if (
              input.expectedReviewItemVersion !== undefined &&
              reviewItem &&
              reviewItem.version !== input.expectedReviewItemVersion
            ) {
              throw new ApplicationError(
                "VERSION_CONFLICT",
                `ReviewItem version conflict: expected ${input.expectedReviewItemVersion}, current ${reviewItem.version}.`,
              );
            }
          }

          const now = clock.now();
          const nowIso = now.toISOString();
          const snapshot = scopeSnapshotForReviewItem(
            await requireSnapshot(current.snapshotDigest, txRepos),
            reviewItem,
          );
          const allEvents = await txRepos.observations.listBySessionId(current.id, { includeDeleted: true });
          const observations = allEvents.filter(o => o.deletedAt === null);
          const retryAfterReveal = !!current.retryAfterReveal;
          const assistanceUsed = extractAssistanceList(observations, assessmentAssistLevel(current));
          if (retryAfterReveal) assistanceUsed.push("retry after reveal");
          const messages = (await txRepos.messages.listBySessionId(current.id)).filter(m => !isCodingQuestion(m));
          const draftAnswer = assessmentDraft(current, snapshot.payload.type, messages);
          const validEvidenceIds = new Set([
            ...observations.map((o) => o.id),
            ...messages.map((m) => m.id),
          ]);

          // Persist one authoritative debrief, including manual edits and coverage.
          const existingAssessments = await txRepos.assessments.listBySessionId(current.id);
          const saved = safeParseDebrief(current.debriefSummaryJson);
          const userAnswers = collectUserAnswers(messages, draftAnswer);
          const debrief = !input.manualAssessments?.length && saved?.assessments.length
            ? saved
            : buildStaticRubricDebrief({
                sessionId: current.id,
                cardId: current.cardId,
                rubricRevision: snapshot.rubricRevision,
                rubric: snapshot.payload.rubric,
                manualAssessments: input.manualAssessments,
                validEvidenceIds,
                assistanceUsed,
                latestRunVerdict: extractLatestRunVerdict(observations),
                solutionExposed: current.solutionExposed,
                mode: current.mode,
                hasTargetReviewItem: current.reviewItemId !== null,
                userAnswers,
                createdAt: nowIso,
                nextId: (p) => ids.nextId(p),
              });
          const assessmentsToSave = existingAssessments.length ? [] : debrief.assessments;
          if (assessmentsToSave.length) {
            await txRepos.assessments.insertMany(assessmentsToSave);
          }

          // FSRS single-write update (NEVER called in Learning mode)
          let savedLog: FsrsReviewLogRecord | null = existingLog;
          let savedFsrsState: FsrsStateRecord | null = currentFsrsState;

          if (
            ratingDecision.shouldGrade &&
            ratingDecision.effectiveRating &&
            current.reviewItemId &&
            !existingLog
          ) {
            const priorState =
              currentFsrsState ??
              fsrs.createInitialState(current.reviewItemId, now);
            const scheduleResult = fsrs.schedule(
              priorState,
              ratingDecision.effectiveRating,
              now,
            );

            const log: FsrsReviewLogRecord = {
              id: ids.nextId("flog"),
              sessionId: current.id,
              reviewItemId: current.reviewItemId,
              rating: ratingDecision.effectiveRating,
              reviewedAt: nowIso,
              priorStateJson: JSON.stringify(priorState),
              nextStateJson: JSON.stringify(scheduleResult.nextState),
              scheduledDays: scheduleResult.scheduledDays,
              elapsedDays: scheduleResult.elapsedDays,
              schedulerVersion: fsrs.schedulerVersion,
              schedulerConfigJson: fsrs.schedulerConfigJson,
            };

            await txRepos.fsrs.appendLog(log);
            await txRepos.fsrs.upsertState(scheduleResult.nextState);
            savedLog = log;
            savedFsrsState = scheduleResult.nextState;
          }

          const draftFinalSession: SessionRecord = {
            ...current,
            stage: "COMPLETED",
            debriefSummaryJson: JSON.stringify(debrief),
            endReason: input.endReason ?? current.endReason ?? "submitted",
            userFinalRating:
              current.mode === "learning"
                ? null
                : ratingDecision.effectiveRating,
            pendingOperationId: null,
            version: current.version + 1,
            endedAt: nowIso,
            updatedAt: nowIso,
          };

          const allSessionAssessments =
            existingAssessments.length > 0
              ? existingAssessments
              : assessmentsToSave;
          const weaknessTransitions = await updateWeaknessesFromSessionInTxn({
            repos: txRepos,
            session: draftFinalSession,
            assessments: allSessionAssessments,
            observations: allEvents,
            retryAfterReveal,
            reviewItem,
            enrollWeaknesses: input.enrollWeaknesses,
            fsrs,
            now,
            nowIso,
            nextId: (p) => ids.nextId(p),
          });

          const finalSession: SessionRecord =
            weaknessTransitions.length > 0
              ? {
                  ...draftFinalSession,
                  debriefSummaryJson: JSON.stringify({
                    ...debrief,
                    weaknessTransitions,
                  }),
                }
              : draftFinalSession;
          await saveUpdatedSession(finalSession, current.version, txRepos);

          return {
            session: finalSession,
            alreadyCompleted: false,
            reviewLog: savedLog,
            fsrsState: savedFsrsState,
            assessmentsSaved: assessmentsToSave.length,
            weaknessTransitions,
          };
        });
      } catch (err) {
        mapDomainError(err);
      }
    },
  };
}
