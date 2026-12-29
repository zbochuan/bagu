import { asc, desc, eq, inArray } from "drizzle-orm";
import type {
  AssessmentRecord,
  AssessmentVerdict,
  EvaluatorType,
  WeaknessItemRecord,
  WeaknessStatus,
} from "@/core/contracts";
import type { AssessmentRepository, WeaknessRepository } from "@/core/ports";
import { assessments, weaknessItems } from "../schema";
import { safeStringArray, type DbExecutor } from "./utils";

export function mapAssessmentRow(
  row: typeof assessments.$inferSelect,
): AssessmentRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    cardId: row.cardId,
    rubricRevision: row.rubricRevision,
    criterionId: row.criterionId,
    skillId: row.skillId,
    verdict: row.verdict as AssessmentVerdict,
    evidenceIds: safeStringArray(row.evidenceIdsJson),
    assistanceUsed: safeStringArray(row.assistanceUsedJson),
    confidence: row.confidence ?? null,
    rationale: row.rationale,
    evaluatorType: row.evaluatorType as EvaluatorType,
    evaluatorModel: row.evaluatorModel ?? null,
    promptVersion: row.promptVersion ?? null,
    required: Boolean(row.required),
    evidenceInvalidated: Boolean(row.evidenceInvalidated),
    createdAt: row.createdAt,
  };
}

export function mapWeaknessRow(
  row: typeof weaknessItems.$inferSelect,
): WeaknessItemRecord {
  return {
    id: row.id,
    skillId: row.skillId,
    taskKey: row.taskKey ?? null,
    title: row.title,
    description: row.description,
    status: row.status as WeaknessStatus,
    evidenceCount: row.evidenceCount,
    distinctAttemptCount: row.distinctAttemptCount,
    severityScore: row.severityScore,
    latestSessionId: row.latestSessionId ?? null,
    supportingAssessmentIds: safeStringArray(row.supportingAssessmentIdsJson),
    proposedReviewItemId: row.proposedReviewItemId ?? null,
    firstSeenAt: row.firstSeenAt,
    lastSeenAt: row.lastSeenAt,
    updatedAt: row.updatedAt,
  };
}

export class DrizzleAssessmentRepository implements AssessmentRepository {
  constructor(private readonly db: DbExecutor) {}

  async insertMany(items: AssessmentRecord[]): Promise<void> {
    for (const a of items) {
      await this.db.insert(assessments).values({
        id: a.id,
        sessionId: a.sessionId,
        cardId: a.cardId,
        rubricRevision: a.rubricRevision,
        criterionId: a.criterionId,
        skillId: a.skillId,
        verdict: a.verdict,
        evidenceIdsJson: JSON.stringify(a.evidenceIds),
        assistanceUsedJson: JSON.stringify(a.assistanceUsed),
        confidence: a.confidence,
        rationale: a.rationale,
        evaluatorType: a.evaluatorType,
        evaluatorModel: a.evaluatorModel,
        promptVersion: a.promptVersion,
        required: a.required,
        evidenceInvalidated: a.evidenceInvalidated,
        createdAt: a.createdAt,
      });
    }
  }

  async listBySessionId(sessionId: string): Promise<AssessmentRecord[]> {
    const rows = await this.db
      .select()
      .from(assessments)
      .where(eq(assessments.sessionId, sessionId))
      .orderBy(asc(assessments.createdAt));
    return rows.map(mapAssessmentRow);
  }

  async listBySkillId(skillId: string): Promise<AssessmentRecord[]> {
    const rows = await this.db
      .select()
      .from(assessments)
      .where(eq(assessments.skillId, skillId))
      .orderBy(desc(assessments.createdAt));
    return rows.map(mapAssessmentRow);
  }

  async listAll(): Promise<AssessmentRecord[]> {
    const rows = await this.db
      .select()
      .from(assessments)
      .orderBy(desc(assessments.createdAt));
    return rows.map(mapAssessmentRow);
  }

  async markEvidenceInvalidatedBySession(sessionId: string): Promise<void> {
    await this.db
      .update(assessments)
      .set({ evidenceInvalidated: true })
      .where(eq(assessments.sessionId, sessionId));
  }
}

export class DrizzleWeaknessRepository implements WeaknessRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string): Promise<WeaknessItemRecord | null> {
    const rows = await this.db
      .select()
      .from(weaknessItems)
      .where(eq(weaknessItems.id, id))
      .limit(1);
    return rows[0] ? mapWeaknessRow(rows[0]) : null;
  }

  async findBySkillId(skillId: string): Promise<WeaknessItemRecord | null> {
    const rows = await this.db
      .select()
      .from(weaknessItems)
      .where(eq(weaknessItems.skillId, skillId))
      .limit(1);
    return rows[0] ? mapWeaknessRow(rows[0]) : null;
  }

  async list(options?: {
    statuses?: WeaknessItemRecord["status"][];
  }): Promise<WeaknessItemRecord[]> {
    const rows = await this.db
      .select()
      .from(weaknessItems)
      .where(
        options?.statuses && options.statuses.length > 0
          ? inArray(weaknessItems.status, options.statuses)
          : undefined,
      )
      .orderBy(desc(weaknessItems.severityScore), desc(weaknessItems.lastSeenAt));
    return rows.map(mapWeaknessRow);
  }

  async upsert(item: WeaknessItemRecord): Promise<void> {
    await this.db
      .insert(weaknessItems)
      .values({
        id: item.id,
        skillId: item.skillId,
        taskKey: item.taskKey,
        title: item.title,
        description: item.description,
        status: item.status,
        evidenceCount: item.evidenceCount,
        distinctAttemptCount: item.distinctAttemptCount,
        severityScore: item.severityScore,
        latestSessionId: item.latestSessionId,
        supportingAssessmentIdsJson: JSON.stringify(item.supportingAssessmentIds),
        proposedReviewItemId: item.proposedReviewItemId,
        firstSeenAt: item.firstSeenAt,
        lastSeenAt: item.lastSeenAt,
        updatedAt: item.updatedAt,
      })
      .onConflictDoUpdate({
        target: weaknessItems.skillId,
        set: {
          taskKey: item.taskKey,
          title: item.title,
          description: item.description,
          status: item.status,
          evidenceCount: item.evidenceCount,
          distinctAttemptCount: item.distinctAttemptCount,
          severityScore: item.severityScore,
          latestSessionId: item.latestSessionId,
          supportingAssessmentIdsJson: JSON.stringify(
            item.supportingAssessmentIds,
          ),
          proposedReviewItemId: item.proposedReviewItemId,
          lastSeenAt: item.lastSeenAt,
          updatedAt: item.updatedAt,
        },
      });
  }
}
