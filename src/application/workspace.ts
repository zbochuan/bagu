import type {
  AssessmentRecord,
  FsrsStateRecord,
  PrivacyPolicy,
  ReviewItem,
  WeaknessItemRecord,
} from "@/core/contracts";
import { ApplicationError } from "./errors";
import type {
  BaguApplication,
  DeleteRawEvidenceInput,
  DeleteRawEvidenceResult,
  ManageWeaknessInput,
  ManageWeaknessResult,
  UpdateSettingsInput,
  WorkspaceExportData,
} from "./types";
import { type ApplicationContext, mapDomainError } from "./context";

export function workspaceCommands(deps: ApplicationContext): Pick<BaguApplication,
  "manageWeakness" | "deleteRawEvidence" | "listEvidenceSessionIds" | "exportWorkspaceData" | "updateSettings"
> {
  const { repos, unitOfWork, fsrs, clock, ids, requireSession } = deps;

  return {
    async manageWeakness(
      input: ManageWeaknessInput,
    ): Promise<ManageWeaknessResult> {
      try {
        return await unitOfWork.runInTransaction(async (txRepos) => {
          const existing = await txRepos.weaknesses.findById(input.weaknessId);
          if (!existing) {
            throw new ApplicationError(
              "NOT_FOUND",
              `Weakness "${input.weaknessId}" not found.`,
            );
          }
          const nowIso = clock.nowIso();

          if (input.action === "dismiss") {
            const updated: WeaknessItemRecord = {
              ...existing,
              status: "dismissed",
              updatedAt: nowIso,
            };
            await txRepos.weaknesses.upsert(updated);
            return { weakness: updated, createdReviewItem: null };
          }

          if (input.action === "confirm") {
            const updated: WeaknessItemRecord = {
              ...existing,
              status: "confirmed",
              updatedAt: nowIso,
            };
            await txRepos.weaknesses.upsert(updated);
            return { weakness: updated, createdReviewItem: null };
          }

          // create_review_item: reuse existing active item with same taskKey if compatible
          const targetTaskKey = `${existing.skillId}.targeted`;
          const existingItem =
            await txRepos.reviewItems.findActiveByTaskKey(targetTaskKey);
          if (existingItem) {
            const updated: WeaknessItemRecord = {
              ...existing,
              proposedReviewItemId: existingItem.id,
              updatedAt: nowIso,
            };
            await txRepos.weaknesses.upsert(updated);
            return { weakness: updated, createdReviewItem: existingItem };
          }

          let cardId = input.targetCardId;
          if (!cardId) {
            const allCards = await txRepos.cards.list();
            const matching = allCards.find((c) =>
              c.skillIds.includes(existing.skillId),
            );
            cardId = matching?.id ?? allCards[0]?.id;
          }
          if (!cardId) {
            throw new ApplicationError(
              "NOT_FOUND",
              "No card available to attach the targeted ReviewItem.",
            );
          }
          const card = await txRepos.cards.findById(cardId);
          if (!card) {
            throw new ApplicationError("NOT_FOUND", `Card "${cardId}" not found.`);
          }

          const newItem: ReviewItem = {
            id: ids.nextId("ri"),
            cardId: card.id,
            skillId: existing.skillId,
            taskKey: targetTaskKey,
            targetType: "skill_task",
            prompt:
              input.prompt?.trim() ||
              `Targeted check for skill "${existing.skillId}": ${existing.title}`,
            successCondition:
              input.successCondition?.trim() ||
              `Pass an independent check on "${existing.skillId}" without hints or solution exposure.`,
            compatibleSnapshotDigest: card.activeSnapshotDigest,
            status: "active",
            version: 1,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          await txRepos.reviewItems.upsert(newItem);
          const initialState = fsrs.createInitialState(newItem.id, clock.now());
          await txRepos.fsrs.upsertState(initialState);

          const updated: WeaknessItemRecord = {
            ...existing,
            status: existing.status === "proposed" ? "confirmed" : existing.status,
            proposedReviewItemId: newItem.id,
            updatedAt: nowIso,
          };
          await txRepos.weaknesses.upsert(updated);
          return { weakness: updated, createdReviewItem: newItem };
        });
      } catch (err) {
        mapDomainError(err);
      }
    },

    async deleteRawEvidence(
      input: DeleteRawEvidenceInput,
    ): Promise<DeleteRawEvidenceResult> {
      try {
        return await unitOfWork.runInTransaction(async (txRepos) => {
          const session = await requireSession(input.sessionId, txRepos);
          // Invalidate outstanding runner/model replies as well as stored copies.
          await deps.saveUpdatedSession({
            ...session,
            draftCode: "",
            draftAnswer: "",
            pendingOperationId: null,
            debriefSummaryJson: null,
            version: session.version + 1,
          }, session.version, txRepos);
          const observationsDeleted = await txRepos.observations.softDeleteBySession(
            input.sessionId,
          );
          const messagesDeleted = await txRepos.messages.softDeleteBySession(
            input.sessionId,
          );
          const sessionAssessments = await txRepos.assessments.listBySessionId(
            input.sessionId,
          );
          await txRepos.assessments.markEvidenceInvalidatedBySession(
            input.sessionId,
          );

          // Rebuild weakness evidence counts from remaining non-invalidated assessments
          const allWeaknesses = await txRepos.weaknesses.list();
          let weaknessesRebuilt = 0;
          const nowIso = clock.nowIso();
          for (const w of allWeaknesses) {
            const skillAssessments = await txRepos.assessments.listBySkillId(
              w.skillId,
            );
            const validSupporting = skillAssessments.filter(
              (a) =>
                !a.evidenceInvalidated &&
                (a.verdict === "fail" || a.verdict === "partial"),
            );
            const distinctSessions = new Set(
              validSupporting.map((a) => a.sessionId),
            );
            if (
              distinctSessions.size !== w.distinctAttemptCount ||
              validSupporting.length !== w.supportingAssessmentIds.length
            ) {
              await txRepos.weaknesses.upsert({
                ...w,
                evidenceCount: distinctSessions.size,
                distinctAttemptCount: distinctSessions.size,
                supportingAssessmentIds: validSupporting.map((a) => a.id),
                updatedAt: nowIso,
              });
              weaknessesRebuilt += 1;
            }
          }

          let fsrsHistoryPreserved = true;
          if (input.deleteFsrsHistory) {
            await txRepos.fsrs.deleteLogsForSession(input.sessionId);
            fsrsHistoryPreserved = false;
          }

          return {
            sessionId: input.sessionId,
            observationsDeleted,
            messagesDeleted,
            assessmentsInvalidated: sessionAssessments.length,
            fsrsHistoryPreserved,
            weaknessesRebuilt,
          };
        });
      } catch (err) {
        mapDomainError(err);
      }
    },

    async listEvidenceSessionIds(cutoffIso: string) {
      return repos.sessions.listIdsUpdatedThrough(cutoffIso);
    },

    async exportWorkspaceData(): Promise<WorkspaceExportData> {
      const [
        settings,
        cards,
        reviewLogs,
        sessions,
        weaknesses,
      ] = await Promise.all([
        repos.settings.get(),
        repos.cards.list({ includeArchived: true }),
        repos.fsrs.listLogs({ limit: 5000 }),
        repos.sessions.listRecent(1000),
        repos.weaknesses.list(),
      ]);

      const reviewItems: ReviewItem[] = [];
      const fsrsStates: FsrsStateRecord[] = [];
      for (const c of cards) {
        const items = await repos.reviewItems.listByCardId(c.id);
        reviewItems.push(...items);
        for (const item of items) {
          const state = await repos.fsrs.getState(item.id);
          if (state) fsrsStates.push(state);
        }
      }

      const assessments: AssessmentRecord[] = [];
      for (const s of sessions) {
        const list = await repos.assessments.listBySessionId(s.id);
        assessments.push(...list);
      }

      return {
        exportedAt: clock.nowIso(),
        settings,
        cards,
        reviewItems,
        fsrsStates,
        fsrsReviewLogs: reviewLogs,
        sessions,
        assessments,
        weaknesses,
      };
    },

    async updateSettings(input: UpdateSettingsInput) {
      const current = await repos.settings.get();
      const next = {
        ...current,
        privacyPolicy: (input.privacyPolicy ?? current.privacyPolicy) as PrivacyPolicy,
        defaultMode: input.defaultMode ?? current.defaultMode,
        defaultStrictness: input.defaultStrictness ?? current.defaultStrictness,
        defaultAssistLevel: input.defaultAssistLevel ?? current.defaultAssistLevel,
        retentionDays: input.retentionDays ?? current.retentionDays,
        activeProviderId:
          input.activeProviderId !== undefined
            ? input.activeProviderId
            : current.activeProviderId,
        providers: input.providers ?? current.providers,
        vimEnabled: input.vimEnabled ?? current.vimEnabled,
        updatedAt: clock.nowIso(),
      };
      await repos.settings.save(next);
      return next;
    },
  };
}
