import { sql } from "drizzle-orm";
import { BackupSchema, type WorkspaceBackup } from "@/core/contracts/backup";
import { findForbiddenExecutableKeys, isSafeRelativeContentPath } from "@/core/content/validation";
import * as tables from "../schema";
import { backfillRevealedRetries } from "../client";
import type { DbExecutor } from "./utils";
import { DrizzleSettingsRepository } from "./settings-repository";
import { DrizzleCardRepository } from "./card-repository";
import { mapAssessmentRow, mapWeaknessRow } from "./assessment-repository";

// Call inside a single transaction so drafts, evidence and grades agree.
export function backupRepository(db: DbExecutor) {
  const settings = new DrizzleSettingsRepository(db);
  return {
    async read(exportedAt: string): Promise<WorkspaceBackup> {
      const snapshots = await db.select().from(tables.cardSnapshots);
      return BackupSchema.parse({
        format: "bagu-workspace", version: 1, exportedAt,
        settings: await settings.get(),
        skills: await db.select().from(tables.skills),
        cards: await new DrizzleCardRepository(db).list({ includeArchived: true }),
        snapshots: snapshots.map(({ payloadJson, ...row }) => ({
          ...row, payload: JSON.parse(payloadJson),
        })),
        reviewItems: await db.select().from(tables.reviewItems),
        fsrsStates: await db.select().from(tables.fsrsStates),
        fsrsReviewLogs: await db.select().from(tables.fsrsReviewLogs),
        sessions: await db.select().from(tables.sessions),
        observations: await db.select().from(tables.observations),
        messages: await db.select().from(tables.examinerMessages),
        assessments: (await db.select().from(tables.assessments)).map(mapAssessmentRow),
        weaknesses: (await db.select().from(tables.weaknessItems)).map(mapWeaknessRow),
        takeaways: await db.select().from(tables.personalTakeaways),
        syncMeta: await db.select().from(tables.syncMeta),
      });
    },

    async replace(data: WorkspaceBackup) {
      const snapshots = new Map(data.snapshots.map(s => [s.digest, s.cardId]));
      if (data.snapshots.some(s => s.cardId !== s.payload.card_id ||
            findForbiddenExecutableKeys(s.payload.fixtures).length ||
            s.payload.cheatsheet_refs.some(ref => !isSafeRelativeContentPath(ref))) ||
          data.cards.some(c => snapshots.get(c.activeSnapshotDigest) !== c.id ||
            !isSafeRelativeContentPath(c.contentPath)) ||
          data.sessions.some(s => snapshots.get(s.snapshotDigest) !== s.cardId)) {
        throw new Error("Invalid snapshot references");
      }
      // Delete children first. A constraint failure at any point rolls back the replacement.
      for (const table of [
        tables.personalTakeaways, tables.weaknessItems, tables.assessments, tables.examinerMessages,
        tables.observations, tables.fsrsReviewLogs, tables.sessions, tables.fsrsStates,
        tables.reviewItems, tables.cardSnapshots, tables.cardSkills, tables.skills, tables.cards,
        tables.appSettings, tables.syncMeta,
      ]) await db.delete(table);

      for (const row of data.skills) await db.insert(tables.skills).values(row);
      for (const { skillIds, tags, cheatsheetRefs, ...row } of data.cards) {
        await db.insert(tables.cards).values({
          ...row, tagsJson: JSON.stringify(tags), cheatsheetRefsJson: JSON.stringify(cheatsheetRefs),
        });
        for (const skillId of skillIds) {
          await db.insert(tables.cardSkills).values({ cardId: row.id, skillId });
        }
      }
      for (const { payload, ...row } of data.snapshots) {
        await db.insert(tables.cardSnapshots).values({ ...row, payloadJson: JSON.stringify(payload) });
      }
      for (const row of data.reviewItems) await db.insert(tables.reviewItems).values(row);
      for (const row of data.fsrsStates) await db.insert(tables.fsrsStates).values(row);
      for (const row of data.sessions) {
        // A running model or Python process cannot move with its draft.
        await db.insert(tables.sessions).values({ ...row, pendingOperationId: null });
      }
      for (const row of data.fsrsReviewLogs) await db.insert(tables.fsrsReviewLogs).values(row);
      for (const row of data.observations) await db.insert(tables.observations).values(row);
      for (const row of data.messages) await db.insert(tables.examinerMessages).values(row);
      for (const { evidenceIds, assistanceUsed, ...row } of data.assessments) {
        await db.insert(tables.assessments).values({
          ...row, evidenceIdsJson: JSON.stringify(evidenceIds), assistanceUsedJson: JSON.stringify(assistanceUsed),
        });
      }
      const legacyRetries = data.sessions.filter(row => row.parentSessionId && row.retryAfterReveal === undefined);
      if (legacyRetries.length) {
        const ids = JSON.stringify(legacyRetries.map(row => row.id));
        await db.run(sql`${backfillRevealedRetries} AND id IN (SELECT value FROM json_each(${ids}))`);
      }
      for (const { supportingAssessmentIds, ...row } of data.weaknesses) {
        await db.insert(tables.weaknessItems).values({
          ...row, supportingAssessmentIdsJson: JSON.stringify(supportingAssessmentIds),
        });
      }
      for (const row of data.takeaways ?? []) {
        await db.insert(tables.personalTakeaways).values(row);
      }
      for (const row of data.syncMeta) await db.insert(tables.syncMeta).values(row);
      // A file cannot grant permission to send future answers to another machine.
      await settings.save({
        ...data.settings, privacyPolicy: "local_only", activeProviderId: null,
        providers: data.settings.providers.map(p => ({ ...p, optedIn: false, optedInAt: null })),
      });
      if ((await db.all(sql.raw("PRAGMA foreign_key_check"))).length) {
        throw new Error("Unlinked records");
      }
    },
  };
}
