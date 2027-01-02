import { assistanceFlags } from "@/core/assessment";
import type {
  ExaminerMessageRecord,
  ObservationRecord,
  ReviewItem,
  SessionRecord,
} from "@/core/contracts";
import {
  NEUTRAL_LEARNING_OPENING,
  assertTransition,
  extractBaguPromptParts,
  initialStageForCardType,
  resolveResumeStage,
  resolveTransitionAfterGiveUp,
  validateCommandGuard,
} from "@/core/session";
import { ApplicationError } from "./errors";
import type {
  BaguApplication,
  CheckpointDraftInput,
  DiscardDraftInput,
  DiscardDraftResult,
  GiveUpInput,
  GiveUpResult,
  PauseSessionInput,
  RecordObservationInput,
  ResumeSessionInput,
  StartSessionInput,
  StartSessionResult,
} from "./types";
import { type ApplicationContext, mapDomainError } from "./context";
import { scopeSnapshotForReviewItem } from "./weakness-enrollment";

export function sessionCommands(deps: ApplicationContext): Pick<BaguApplication,
  "startSession" | "checkpointDraft" | "recordObservation" | "giveUp" | "pauseSession" | "resumeSession" | "discardDraft"
> {
  const { unitOfWork, clock, ids, requireSession, requireSnapshot, saveUpdatedSession } = deps;

  return {
    async startSession(input: StartSessionInput): Promise<StartSessionResult> {
      try {
        return await unitOfWork.runInTransaction(async (txRepos) => {
          const card = await txRepos.cards.findById(input.cardId);
          if (!card) {
            throw new ApplicationError(
              "NOT_FOUND",
              `Card "${input.cardId}" not found.`,
            );
          }
          const snapshot = await txRepos.snapshots.findByDigest(
            card.activeSnapshotDigest,
          );
          if (!snapshot) {
            throw new ApplicationError(
              "NOT_FOUND",
              `Active snapshot "${card.activeSnapshotDigest}" missing for card "${card.id}".`,
            );
          }

          let reviewItem: ReviewItem | null = null;
          if (input.reviewItemId) {
            reviewItem = await txRepos.reviewItems.findById(input.reviewItemId);
            if (!reviewItem) {
              throw new ApplicationError(
                "NOT_FOUND",
                `ReviewItem "${input.reviewItemId}" not found.`,
              );
            }
          } else if (input.reviewItemId === undefined) {
            // Attach default active whole-card ReviewItem when present
            const active = await txRepos.reviewItems.findActiveByTaskKey(card.taskKey);
            if (active && active.cardId === card.id) {
              reviewItem = active;
            }
          }

          const scopedSnapshot = scopeSnapshotForReviewItem(
            snapshot,
            reviewItem,
          );
          const settings = await txRepos.settings.get();
          if (input.reuseDraft) {
            const drafts = await txRepos.sessions.listActive();
            for (const session of drafts) {
              if (session.id === input.excludedDraftId) continue;
              if (session.cardId !== card.id ||
                session.mode !== (input.mode ?? settings.defaultMode) ||
                session.reviewItemId !== (reviewItem?.id ?? null) ||
                session.parentSessionId !== (input.parentSessionId ?? null)) continue;
              if (input.reuseDraft === "independent") {
                const stage = session.stage === "PAUSED" ? session.pausedFromStage : session.stage;
                if (stage !== "CODING" || session.mode !== "practice" || session.endReason ||
                  session.parentSessionId || session.solutionExposed || session.assistLevel === "L1" ||
                  session.assistLevel !== (input.assistLevel ?? settings.defaultAssistLevel) ||
                  session.strictness !== (input.strictness ?? settings.defaultStrictness)) continue;
                // A cleared lookup or earlier L1 setting still counts as assistance.
                const events = await txRepos.observations.listBySessionId(session.id, { includeDeleted: true });
                if (Object.values(assistanceFlags(session, events)).some(Boolean)) continue;
              }
              const saved = await txRepos.snapshots.findByDigest(session.snapshotDigest);
              if (!saved) throw new ApplicationError("NOT_FOUND", "Draft snapshot unavailable");
              return { session, card, snapshot: scopeSnapshotForReviewItem(saved, reviewItem), reviewItem };
            }
          }
          const parent = input.parentSessionId
            ? await requireSession(input.parentSessionId, txRepos)
            : null;
          const nowIso = clock.nowIso();
          const stage = initialStageForCardType(card.type);
          const session: SessionRecord = {
            id: ids.nextId("sess"),
            cardId: card.id,
            snapshotDigest: snapshot.digest,
            reviewItemId: reviewItem?.id ?? null,
            parentSessionId: parent?.id ?? null,
            retryAfterReveal: parent?.solutionExposed ?? false,
            mode: input.mode ?? settings.defaultMode,
            strictness: input.strictness ?? settings.defaultStrictness,
            assistLevel: input.assistLevel ?? settings.defaultAssistLevel,
            stage,
            pausedFromStage: null,
            endReason: null,
            version: 1,
            draftCode: scopedSnapshot.payload.starter_code ?? "",
            draftAnswer: "",
            solutionExposed: false,
            pendingOperationId: null,
            elapsedSeconds: 0,
            aiSuggestedRating: null,
            userFinalRating: null,
            debriefSummaryJson: null,
            startedAt: nowIso,
            endedAt: null,
            updatedAt: nowIso,
          };

          await txRepos.sessions.insert(session);

          // Opening Examiner prompt for theory (PROMPT) cards.
          // In Practice mode, emit only the open-ended card prompt (outline
          // stripped) so the initial screen has a single realistic focus.
          // Choose content and metadata source together so fallbacks advance properly.
          if (card.type === "bagu") {
            const isPractice = session.mode === "practice";
            const promptParts = extractBaguPromptParts(scopedSnapshot.payload.prompt_markdown);
            const firstFollowUp = scopedSnapshot.payload.follow_up_prompts[0];
            const useCardPrompt = isPractice && Boolean(promptParts.openingPrompt);
            const useFollowUp = !useCardPrompt && Boolean(firstFollowUp);
            const openingContent = useCardPrompt
              ? promptParts.openingPrompt
              : useFollowUp
                ? firstFollowUp!
                : promptParts.outlineMarkdown
                  ? promptParts.openingPrompt || NEUTRAL_LEARNING_OPENING
                  : scopedSnapshot.payload.prompt_markdown;
            const openingSource = useFollowUp ? "follow_up_0" : "card_prompt";
            await txRepos.messages.insert({
              id: ids.nextId("msg"),
              sessionId: session.id,
              stage: "PROMPT",
              role: "examiner",
              content: openingContent,
              hintTier: null,
              metaJson: JSON.stringify({
                kind: "opening_prompt",
                source: openingSource,
              }),
              createdAt: nowIso,
              deletedAt: null,
            });
          }

          return { session, card, snapshot: scopedSnapshot, reviewItem };
        });
      } catch (err) {
        mapDomainError(err);
      }
    },

    async checkpointDraft(input: CheckpointDraftInput): Promise<SessionRecord> {
      try {
        return await unitOfWork.runInTransaction(async (txRepos) => {
          const current = await requireSession(input.sessionId, txRepos);
          validateCommandGuard({
            session: current,
            expectedVersion: input.expectedVersion,
          });
          if (current.stage === "COMPLETED" || current.stage === "PAUSED") {
            throw new ApplicationError(
              "INVALID_TRANSITION",
              "Cannot checkpoint a paused or completed session.",
            );
          }

          const nowIso = clock.nowIso();
          const assistChanged =
            input.assistLevel !== undefined &&
            input.assistLevel !== current.assistLevel;

          const next: SessionRecord = {
            ...current,
            draftCode: input.draftCode ?? current.draftCode,
            draftAnswer: input.draftAnswer ?? current.draftAnswer,
            elapsedSeconds: input.elapsedSeconds ?? current.elapsedSeconds,
            assistLevel: input.assistLevel ?? current.assistLevel,
            version: current.version + 1,
            updatedAt: nowIso,
          };

          await saveUpdatedSession(next, current.version, txRepos);

          if (assistChanged) {
            await txRepos.observations.insert({
              id: ids.nextId("obs"),
              sessionId: next.id,
              cardId: next.cardId,
              eventType: "assist_change",
              payloadJson: JSON.stringify({
                from: current.assistLevel,
                to: input.assistLevel,
              }),
              createdAt: nowIso,
              deletedAt: null,
            });
          }

          return next;
        });
      } catch (err) {
        mapDomainError(err);
      }
    },

    async recordObservation(
      input: RecordObservationInput,
    ): Promise<ObservationRecord> {
      try {
        return await unitOfWork.runInTransaction(async txRepos => {
          const session = await requireSession(input.sessionId, txRepos);
          if (session.stage === "COMPLETED") {
            throw new ApplicationError("INVALID_TRANSITION", "A completed attempt cannot receive new observations.");
          }
          const nowIso = clock.nowIso();
          const obs: ObservationRecord = {
            id: ids.nextId("obs"),
            sessionId: session.id,
            cardId: session.cardId,
            eventType: input.eventType,
            payloadJson: JSON.stringify(input.payload ?? {}),
            createdAt: nowIso,
            deletedAt: null,
          };
          await txRepos.observations.insert(obs);

          if (input.eventType === "solution_reveal" && !session.solutionExposed) {
            const next: SessionRecord = {
              ...session,
              solutionExposed: true,
              version: session.version + 1,
              updatedAt: nowIso,
            };
            await saveUpdatedSession(next, session.version, txRepos);
          }

          return obs;
        });
      } catch (err) {
        mapDomainError(err);
      }
    },

    async giveUp(input: GiveUpInput): Promise<GiveUpResult> {
      try {
        return await unitOfWork.runInTransaction(async (txRepos) => {
          const current = await requireSession(input.sessionId, txRepos);
          validateCommandGuard({
            session: current,
            expectedVersion: input.expectedVersion,
          });
          const nextStage = resolveTransitionAfterGiveUp(
            input.openGuidedReview !== false,
          );
          assertTransition(current.stage, nextStage);

          const snapshot = await requireSnapshot(current.snapshotDigest, txRepos);
          const nowIso = clock.nowIso();

          const obs: ObservationRecord = {
            id: ids.nextId("obs"),
            sessionId: current.id,
            cardId: current.cardId,
            eventType: "solution_reveal",
            payloadJson: JSON.stringify({ reason: "gave_up", nextStage }),
            createdAt: nowIso,
            deletedAt: null,
          };
          await txRepos.observations.insert(obs);

          const examinerMessage: ExaminerMessageRecord = {
            id: ids.nextId("msg"),
            sessionId: current.id,
            stage: nextStage,
            role: "examiner",
            content:
              nextStage === "GUIDED_REVIEW"
                ? "Attempt frozen. Let's walk through the first blocker step by step before retrying with the solution hidden."
                : "Attempt frozen. Proceed to debrief when ready.",
            hintTier: null,
            metaJson: JSON.stringify({ kind: "give_up" }),
            createdAt: nowIso,
            deletedAt: null,
          };
          await txRepos.messages.insert(examinerMessage);

          const nextSession: SessionRecord = {
            ...current,
            stage: nextStage,
            endReason: current.endReason ?? "gave_up",
            solutionExposed: true,
            pendingOperationId: null,
            version: current.version + 1,
            updatedAt: nowIso,
          };
          await saveUpdatedSession(nextSession, current.version, txRepos);

          return {
            session: nextSession,
            solutionCode: snapshot.payload.solution_code || null,
            observation: obs,
            examinerMessage,
          };
        });
      } catch (err) {
        mapDomainError(err);
      }
    },

    async pauseSession(input: PauseSessionInput): Promise<SessionRecord> {
      try {
        return await unitOfWork.runInTransaction(async (txRepos) => {
          const current = await requireSession(input.sessionId, txRepos);
          validateCommandGuard({
            session: current,
            expectedVersion: input.expectedVersion,
          });
          if (current.stage === "PAUSED") return current;
          assertTransition(current.stage, "PAUSED");

          const nextSession: SessionRecord = {
            ...current,
            pausedFromStage: current.stage,
            stage: "PAUSED",
            elapsedSeconds: input.elapsedSeconds ?? current.elapsedSeconds,
            pendingOperationId: null,
            version: current.version + 1,
            updatedAt: clock.nowIso(),
          };
          await saveUpdatedSession(nextSession, current.version, txRepos);
          return nextSession;
        });
      } catch (err) {
        mapDomainError(err);
      }
    },

    async resumeSession(input: ResumeSessionInput): Promise<SessionRecord> {
      try {
        return await unitOfWork.runInTransaction(async (txRepos) => {
          const current = await requireSession(input.sessionId, txRepos);
          validateCommandGuard({
            session: current,
            expectedVersion: input.expectedVersion,
          });
          const snapshot = await requireSnapshot(current.snapshotDigest, txRepos);
          const resolved = resolveResumeStage(
            current,
            snapshot.payload.type,
            input.deadlineAtMs ?? null,
            clock.now().getTime(),
          );

          const nextSession: SessionRecord = {
            ...current,
            stage: resolved.nextStage,
            pausedFromStage: null,
            endReason: resolved.timedOut ? resolved.endReason : current.endReason,
            pendingOperationId: null,
            version: current.version + 1,
            updatedAt: clock.nowIso(),
          };
          await saveUpdatedSession(nextSession, current.version, txRepos);
          return nextSession;
        });
      } catch (err) {
        mapDomainError(err);
      }
    },

    async discardDraft(input: DiscardDraftInput): Promise<DiscardDraftResult> {
      try {
        return await unitOfWork.runInTransaction(async (txRepos) => {
          const current = await requireSession(input.sessionId, txRepos);
          if (current.stage === "COMPLETED") {
            throw new ApplicationError(
              "INVALID_TRANSITION",
              `Cannot discard completed session "${current.id}".`,
            );
          }
          validateCommandGuard({
            session: current,
            expectedVersion: input.expectedVersion,
          });
          if (current.reviewItemId) {
            const log = await txRepos.fsrs.findLogBySessionAndItem(
              current.id,
              current.reviewItemId,
            );
            if (log) {
              throw new ApplicationError(
                "CONFLICT",
                `Session "${current.id}" already has an FSRS review log and cannot be discarded.`,
              );
            }
          }
          const existingAssessments = await txRepos.assessments.listBySessionId(current.id);
          if (existingAssessments.length > 0) {
            throw new ApplicationError(
              "CONFLICT",
              `Session "${current.id}" has saved assessments and cannot be discarded.`,
            );
          }
          await txRepos.takeaways.detachSession(current.id);
          await txRepos.messages.deleteBySession(current.id);
          await txRepos.observations.deleteBySession(current.id);
          const deleted = await txRepos.sessions.deleteIfIncomplete(current.id);
          if (!deleted) {
            throw new ApplicationError(
              "CONFLICT",
              `Could not discard session "${current.id}".`,
            );
          }
          return {
            sessionId: current.id,
            cardId: current.cardId,
            discarded: true,
          };
        });
      } catch (err) {
        mapDomainError(err);
      }
    },
  };
}
