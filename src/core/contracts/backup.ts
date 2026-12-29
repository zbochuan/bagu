import { z } from "zod";
import { CardRecordSchema, CardSnapshotRecordSchema, SkillRecordSchema } from "./card";
import {
  AppSettingsRecordSchema, AssessmentRecordSchema, ExaminerMessageRecordSchema,
  FsrsReviewLogRecordSchema, FsrsStateRecordSchema, ObservationRecordSchema,
  PersonalTakeawayRecordSchema, ReviewItemSchema, SessionRecordSchema,
  SyncMetaRecordSchema, WeaknessItemRecordSchema,
} from "./session";

export const BackupSchema = z.strictObject({
  format: z.literal("bagu-workspace"),
  version: z.literal(1),
  exportedAt: z.iso.datetime(),
  settings: AppSettingsRecordSchema,
  skills: z.array(SkillRecordSchema),
  cards: z.array(CardRecordSchema),
  snapshots: z.array(CardSnapshotRecordSchema),
  reviewItems: z.array(ReviewItemSchema),
  fsrsStates: z.array(FsrsStateRecordSchema),
  fsrsReviewLogs: z.array(FsrsReviewLogRecordSchema),
  sessions: z.array(SessionRecordSchema),
  observations: z.array(ObservationRecordSchema),
  messages: z.array(ExaminerMessageRecordSchema),
  assessments: z.array(AssessmentRecordSchema),
  weaknesses: z.array(WeaknessItemRecordSchema),
  takeaways: z.array(PersonalTakeawayRecordSchema).optional(),
  syncMeta: z.array(SyncMetaRecordSchema),
});
export type WorkspaceBackup = z.infer<typeof BackupSchema>;
