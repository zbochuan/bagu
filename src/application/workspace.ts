import type {
  PersonalTakeawayRecord,
  PrivacyPolicy,
  WeaknessItemRecord,
} from "@/core/contracts";
import { ApplicationError } from "./errors";
import type {
  BaguApplication,
  DeleteRawEvidenceInput,
  DeleteRawEvidenceResult,
  EnrollSkillWeaknessInput,
  ManageWeaknessInput,
  ManageWeaknessResult,
  SaveTakeawayInput,
  UpdateSettingsInput,
  WorkspaceExportData,
} from "./types";
import { type ApplicationContext, mapDomainError } from "./context";
import {
  assertSkillExistsInTxn,
  ensureTargetedReviewItemInTxn,
} from "./weakness-enrollment";

export function workspaceCommands(deps: ApplicationContext): Pick<BaguApplication,
  "manageWeakness" | "enrollSkillWeakness" | "deleteRawEvidence" | "listEvidenceSessionIds" | "exportWorkspaceData" | "restoreWorkspaceData" | "saveTakeaway" | "deleteTakeaway" | "listTakeaways" | "updateSettings"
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

          // create_review_item: reuse existing active item or create one preferring syntax_drill
          const enrolled = await ensureTargetedReviewItemInTxn({
            txRepos,
            weakness: existing,
            fsrs,
            now: clock.now(),
            nowIso,
            nextId: (p) => ids.nextId(p),
            prompt: input.prompt,
            successCondition: input.successCondition,
            targetCardId: input.targetCardId,
          });
          return {
            weakness: enrolled.weakness,
            createdReviewItem: enrolled.reviewItem,
          };
        });
      } catch (err) {
        mapDomainError(err);
      }
    },

    async enrollSkillWeakness(
      input: EnrollSkillWeaknessInput,
    ): Promise<ManageWeaknessResult> {
      try {
        return await unitOfWork.runInTransaction(async (txRepos) => {
          await assertSkillExistsInTxn(txRepos, input.skillId);
          const now = clock.now();
          const nowIso = clock.nowIso();

          let existing = await txRepos.weaknesses.findBySkillId(input.skillId);
          if (existing?.status === "dismissed") {
            throw new ApplicationError(
              "CONFLICT",
              `Skill "${input.skillId}" was dismissed in History and cannot be enrolled automatically.`,
            );
          }

          if (!existing) {
            existing = {
              id: ids.nextId("weak"),
              skillId: input.skillId,
              taskKey: input.taskKey ?? null,
              title: input.title,
              description:
                input.prompt?.trim() ||
                `Targeted practice item for skill "${input.skillId}".`,
              status: "proposed",
              evidenceCount: 1,
              distinctAttemptCount: 1,
              severityScore: 0.5,
              latestSessionId: input.sessionId ?? null,
              supportingAssessmentIds: [],
              proposedReviewItemId: null,
              firstSeenAt: nowIso,
              lastSeenAt: nowIso,
              updatedAt: nowIso,
            };
            await txRepos.weaknesses.upsert(existing);
          }

          const enrolled = await ensureTargetedReviewItemInTxn({
            txRepos,
            weakness: existing,
            fsrs,
            now,
            nowIso,
            nextId: (p) => ids.nextId(p),
            prompt: input.prompt,
            successCondition: input.successCondition,
            targetCardId: input.targetCardId,
          });
          return {
            weakness: enrolled.weakness,
            createdReviewItem: enrolled.reviewItem,
          };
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
      return unitOfWork.runInTransaction(tx => tx.backup.read(clock.nowIso()));
    },

    async restoreWorkspaceData(data) {
      await unitOfWork.runInTransaction(tx => tx.backup.replace(data));
    },

    async saveTakeaway(input: SaveTakeawayInput): Promise<PersonalTakeawayRecord> {
      const note = input.note.trim();
      if (!note || note.length > 280) {
        throw new ApplicationError(
          "VALIDATION_ERROR",
          "Personal takeaway must be between 1 and 280 characters.",
        );
      }
      const card = await repos.cards.findById(input.cardId);
      if (!card) {
        throw new ApplicationError("NOT_FOUND", `Card "${input.cardId}" not found.`);
      }
      const skillId = input.skillId ?? null;
      if (skillId) {
        const skill = await repos.skills.findById(skillId);
        if (!skill) {
          throw new ApplicationError("NOT_FOUND", `Skill "${skillId}" not found.`);
        }
      }
      const sessionId = input.sessionId ?? null;
      if (sessionId) {
        const session = await repos.sessions.findById(sessionId);
        if (!session) {
          throw new ApplicationError("NOT_FOUND", `Session "${sessionId}" not found.`);
        }
      }
      const nowIso = clock.nowIso();
      const existing = input.id ? await repos.takeaways.findById(input.id) : null;
      const record: PersonalTakeawayRecord = {
        id: existing?.id ?? input.id ?? ids.nextId("note"),
        cardId: input.cardId,
        skillId,
        sessionId,
        note,
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      await repos.takeaways.upsert(record);
      return record;
    },

    async deleteTakeaway(id: string): Promise<{ deleted: boolean }> {
      return { deleted: await repos.takeaways.deleteById(id) };
    },

    async listTakeaways(filter) {
      return repos.takeaways.list(filter);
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
