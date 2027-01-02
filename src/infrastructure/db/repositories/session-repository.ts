import { inArray, exists, notExists, sql, or, count, gte, lte, and, asc, desc, eq, isNull, lt, max, min, ne, type SQL } from "drizzle-orm";
import type {
  AssistLevel,
  EndReason,
  ExaminerMessageRecord,
  FsrsRating,
  HintTier,
  MessageRole,
  ObservationEventType,
  ObservationRecord,
  SessionMode,
  SessionRecord,
  SessionStage,
  Strictness,
} from "@/core/contracts";
import type {
  MessageRepository,
  ObservationRepository,
  SessionRepository,
  StudyEntry,
  TransferEvidence,
} from "@/core/ports";
import { assessments, cards, cardSnapshots, examinerMessages, observations, reviewItems, sessions } from "../schema";
import type { DbExecutor } from "./utils";

function mapSessionRow(row: typeof sessions.$inferSelect): SessionRecord {
  return {
    id: row.id,
    cardId: row.cardId,
    snapshotDigest: row.snapshotDigest,
    reviewItemId: row.reviewItemId ?? null,
    parentSessionId: row.parentSessionId ?? null,
    retryAfterReveal: row.retryAfterReveal,
    clearedL1: row.clearedL1,
    mode: row.mode as SessionMode,
    strictness: row.strictness as Strictness,
    assistLevel: row.assistLevel as AssistLevel,
    stage: row.stage as SessionStage,
    pausedFromStage: (row.pausedFromStage as SessionStage | null) ?? null,
    endReason: (row.endReason as EndReason | null) ?? null,
    version: row.version,
    draftCode: row.draftCode,
    draftAnswer: row.draftAnswer,
    solutionExposed: Boolean(row.solutionExposed),
    pendingOperationId: row.pendingOperationId ?? null,
    elapsedSeconds: row.elapsedSeconds,
    aiSuggestedRating: (row.aiSuggestedRating as FsrsRating | null) ?? null,
    userFinalRating: (row.userFinalRating as FsrsRating | null) ?? null,
    debriefSummaryJson: row.debriefSummaryJson ?? null,
    startedAt: row.startedAt,
    endedAt: row.endedAt ?? null,
    updatedAt: row.updatedAt,
  };
}

function mapObservationRow(
  row: typeof observations.$inferSelect,
): ObservationRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    cardId: row.cardId,
    eventType: row.eventType as ObservationEventType,
    payloadJson: row.payloadJson,
    createdAt: row.createdAt,
    deletedAt: row.deletedAt ?? null,
  };
}

function mapMessageRow(
  row: typeof examinerMessages.$inferSelect,
): ExaminerMessageRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    stage: row.stage as SessionStage,
    role: row.role as MessageRole,
    content: row.content,
    hintTier: (row.hintTier as HintTier | null) ?? null,
    metaJson: row.metaJson,
    createdAt: row.createdAt,
    deletedAt: row.deletedAt ?? null,
  };
}

const l1Change = and(eq(observations.eventType, "assist_change"), sql`${observations.payloadJson} like '%"L1"%'`);
const duringSession = or(isNull(sessions.endedAt), lte(observations.createdAt, sessions.endedAt));

export class DrizzleSessionRepository implements SessionRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(sessionId: string): Promise<SessionRecord | null> {
    const rows = await this.db
      .select()
      .from(sessions)
      .where(eq(sessions.id, sessionId))
      .limit(1);
    return rows[0] ? mapSessionRow(rows[0]) : null;
  }

  async studyActivity(fromIso: string, toIso: string): Promise<StudyEntry[]> {
    return this.db.select({
      sessionId: sessions.id,
      cardId: sessions.cardId,
      cardTitle: sql<string>`coalesce(json_extract(${cardSnapshots.payloadJson}, '$.title'), ${cards.title})`,
      cardType: sql<StudyEntry["cardType"]>`coalesce(json_extract(${cardSnapshots.payloadJson}, '$.type'), ${cards.type})`,
      endedAt: sql<string>`${sessions.endedAt}`,
      elapsedSeconds: sessions.elapsedSeconds,
      mode: sql<SessionMode>`${sessions.mode}`,
      independentPass: sql`case when ${this.independentPass()} then 1 else 0 end`.mapWith(Boolean),
      solutionExposed: sessions.solutionExposed,
    }).from(sessions)
      .innerJoin(cards, eq(cards.id, sessions.cardId))
      .leftJoin(cardSnapshots, eq(cardSnapshots.digest, sessions.snapshotDigest))
      .where(and(eq(sessions.stage, "COMPLETED"), gte(sessions.endedAt, fromIso), lt(sessions.endedAt, toIso)))
      .orderBy(desc(sessions.endedAt), desc(sessions.id));
  }

  async completionStats() {
    const [stats] = await this.db.select({
      totalCompletedSessions: count(),
      firstActivityAt: min(sessions.endedAt),
      lastActivityAt: max(sessions.endedAt),
    }).from(sessions).where(eq(sessions.stage, "COMPLETED"));
    return stats!;
  }

  async countCompletedSince(sinceIso: string): Promise<number> {
    const [row] = await this.db.select({ total: count() }).from(sessions)
      .where(and(eq(sessions.stage, "COMPLETED"), gte(sessions.endedAt, sinceIso)));
    return row?.total ?? 0;
  }

  private unassistedPractice() {
    return and(
      eq(sessions.mode, "practice"), eq(sessions.stage, "COMPLETED"),
      eq(sessions.solutionExposed, false), ne(sessions.assistLevel, "L1"),
      eq(sessions.clearedL1, false),
      // Clearing the raw evidence does not make a guided attempt independent.
      notExists(this.db.select({ id: observations.id }).from(observations).where(and(
        eq(observations.sessionId, sessions.id),
        duringSession,
        or(inArray(observations.eventType, ["hint_request", "syntax_lookup", "solution_reveal"]), l1Change),
      ))),
      eq(sessions.retryAfterReveal, false),
    );
  }

  async firstSolutionReveals() {
    return this.db.select({
      taskKey: cards.taskKey,
      revealedAt: sql<string>`min(${observations.createdAt})`,
    }).from(observations).innerJoin(cards, eq(cards.id, observations.cardId))
      .where(eq(observations.eventType, "solution_reveal")).groupBy(cards.taskKey);
  }

  async listUnassistedTransferEvidence(skillIds: string[]): Promise<TransferEvidence[]> {
    if (!skillIds.length) return [];
    const rows = await this.db.select({
      sessionId: sessions.id, cardId: sessions.cardId, startedAt: sessions.startedAt, taskKey: cards.taskKey,
      skillId: assessments.skillId, required: assessments.required, verdict: assessments.verdict,
      evidenceInvalidated: assessments.evidenceInvalidated,
    }).from(assessments)
      .innerJoin(sessions, eq(sessions.id, assessments.sessionId))
      .innerJoin(cards, eq(cards.id, sessions.cardId))
      .where(and(inArray(assessments.skillId, skillIds), this.unassistedPractice()))
      .orderBy(asc(sessions.endedAt), asc(sessions.startedAt), asc(sessions.id));
    return rows.map(row => ({ ...row, verdict: row.verdict as TransferEvidence["verdict"] }));
  }

  private independentPass() {
    return and(
      this.unassistedPractice(), eq(sessions.endReason, "ac"),
      or(isNull(sessions.userFinalRating), ne(sessions.userFinalRating, "again")),
      notExists(this.db.select({ id: reviewItems.id }).from(reviewItems).where(and(
        eq(reviewItems.id, sessions.reviewItemId), eq(reviewItems.targetType, "skill_task"),
      ))),
      exists(this.db.select({ id: observations.id }).from(observations).where(and(
        eq(observations.sessionId, sessions.id), eq(observations.eventType, "code_run"),
        isNull(observations.deletedAt),
        sql`case when json_valid(${observations.payloadJson}) then
          json_extract(${observations.payloadJson}, '$.verdict') = 'AC' and
          json_extract(${observations.payloadJson}, '$.totalCount') > 0 end`,
      ))),
    );
  }

  async passedCardIds(): Promise<string[]> {
    const rows = await this.db.selectDistinct({ cardId: sessions.cardId }).from(sessions)
      .where(this.independentPass());
    return rows.map(row => row.cardId);
  }

  async studiedCards() {
    return this.db.select({
      cardId: sessions.cardId,
      practiced: sql`max(${sessions.mode} = 'practice')`.mapWith(Boolean),
    }).from(sessions).where(eq(sessions.stage, "COMPLETED")).groupBy(sessions.cardId);
  }

  async findActive(): Promise<SessionRecord | null> {
    const rows = await this.db
      .select()
      .from(sessions)
      .where(ne(sessions.stage, "COMPLETED"))
      .orderBy(desc(sessions.updatedAt))
      .limit(1);
    return rows[0] ? mapSessionRow(rows[0]) : null;
  }

  async listActive(): Promise<SessionRecord[]> {
    const rows = await this.db
      .select()
      .from(sessions)
      .where(ne(sessions.stage, "COMPLETED"))
      .orderBy(desc(sessions.updatedAt));
    return rows.map(mapSessionRow);
  }

  async listIdsUpdatedThrough(cutoffIso: string): Promise<string[]> {
    const rows = await this.db.select({ id: sessions.id }).from(sessions)
      .where(lte(sessions.updatedAt, cutoffIso));
    return rows.map(({ id }) => id);
  }

  async listRecent(limit = 30, options?: { includeAllDrafts?: boolean }): Promise<SessionRecord[]> {
    const byStart = desc(sessions.startedAt);
    const query = this.db.select().from(sessions).orderBy(byStart);
    if (!options?.includeAllDrafts) return (await query.limit(limit)).map(mapSessionRow);

    // Keep the recent window intact and include every older draft once, even on the same card.
    const recentIds = this.db.select({ id: sessions.id }).from(sessions).orderBy(byStart).limit(limit);
    const rows = await query.where(or(ne(sessions.stage, "COMPLETED"), inArray(sessions.id, recentIds)));
    return rows.map(mapSessionRow);
  }

  async listByCardId(cardId: string): Promise<SessionRecord[]> {
    const rows = await this.db
      .select()
      .from(sessions)
      .where(eq(sessions.cardId, cardId))
      .orderBy(desc(sessions.startedAt));
    return rows.map(mapSessionRow);
  }

  async insert(session: SessionRecord): Promise<void> {
    await this.db.insert(sessions).values({
      id: session.id,
      cardId: session.cardId,
      snapshotDigest: session.snapshotDigest,
      reviewItemId: session.reviewItemId,
      parentSessionId: session.parentSessionId,
      retryAfterReveal: session.retryAfterReveal,
      clearedL1: session.clearedL1,
      mode: session.mode,
      strictness: session.strictness,
      assistLevel: session.assistLevel,
      stage: session.stage,
      pausedFromStage: session.pausedFromStage,
      endReason: session.endReason,
      version: session.version,
      draftCode: session.draftCode,
      draftAnswer: session.draftAnswer,
      solutionExposed: session.solutionExposed,
      pendingOperationId: session.pendingOperationId,
      elapsedSeconds: session.elapsedSeconds,
      aiSuggestedRating: session.aiSuggestedRating,
      userFinalRating: session.userFinalRating,
      debriefSummaryJson: session.debriefSummaryJson,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
      updatedAt: session.updatedAt,
    });
  }

  async update(
    session: SessionRecord,
    expectedVersion: number,
  ): Promise<boolean> {
    // Only redaction can set clearedL1. A previously loaded session must never reset it.
    const result = await this.db
      .update(sessions)
      .set({
        reviewItemId: session.reviewItemId,
        mode: session.mode,
        strictness: session.strictness,
        assistLevel: session.assistLevel,
        stage: session.stage,
        pausedFromStage: session.pausedFromStage,
        endReason: session.endReason,
        version: session.version,
        draftCode: session.draftCode,
        draftAnswer: session.draftAnswer,
        solutionExposed: session.solutionExposed,
        pendingOperationId: session.pendingOperationId,
        elapsedSeconds: session.elapsedSeconds,
        aiSuggestedRating: session.aiSuggestedRating,
        userFinalRating: session.userFinalRating,
        debriefSummaryJson: session.debriefSummaryJson,
        endedAt: session.endedAt,
        updatedAt: session.updatedAt,
      })
      .where(
        and(eq(sessions.id, session.id), eq(sessions.version, expectedVersion)),
      )
      .returning({ id: sessions.id });

    return result.length > 0;
  }

  async deleteIfIncomplete(sessionId: string): Promise<boolean> {
    const result = await this.db
      .delete(sessions)
      .where(and(eq(sessions.id, sessionId), ne(sessions.stage, "COMPLETED")))
      .returning({ id: sessions.id });
    return result.length > 0;
  }
}

export class DrizzleObservationRepository implements ObservationRepository {
  constructor(private readonly db: DbExecutor) {}

  async insert(observation: ObservationRecord): Promise<void> {
    await this.db.insert(observations).values({
      id: observation.id,
      sessionId: observation.sessionId,
      cardId: observation.cardId,
      eventType: observation.eventType,
      payloadJson: observation.payloadJson,
      createdAt: observation.createdAt,
      deletedAt: observation.deletedAt,
    });
  }

  async findById(id: string): Promise<ObservationRecord | null> {
    const rows = await this.db
      .select()
      .from(observations)
      .where(eq(observations.id, id))
      .limit(1);
    return rows[0] ? mapObservationRow(rows[0]) : null;
  }

  async listBySessionId(
    sessionId: string,
    options?: { includeDeleted?: boolean },
  ): Promise<ObservationRecord[]> {
    const rows = await this.db
      .select()
      .from(observations)
      .where(
        options?.includeDeleted
          ? eq(observations.sessionId, sessionId)
          : and(
              eq(observations.sessionId, sessionId),
              isNull(observations.deletedAt),
            ),
      )
      .orderBy(asc(observations.createdAt));
    return rows.map(mapObservationRow);
  }

  async listByEventType(
    eventType: ObservationEventType,
  ): Promise<ObservationRecord[]> {
    const rows = await this.db
      .select()
      .from(observations)
      .where(
        and(
          eq(observations.eventType, eventType),
          isNull(observations.deletedAt),
        ),
      )
      .orderBy(asc(observations.createdAt));
    return rows.map(mapObservationRow);
  }

  private redact(scope: SQL): Promise<number> {
    const target = and(isNull(observations.deletedAt), scope);
    return this.db.transaction(async tx => {
      // Once per session, retain only whether any erased change involved L1.
      const assisted = tx.select({ id: observations.sessionId }).from(observations)
        .innerJoin(sessions, eq(sessions.id, observations.sessionId))
        .where(and(target, duringSession, l1Change));
      await tx.update(sessions).set({ clearedL1: true }).where(inArray(sessions.id, assisted));
      const rows = await tx.update(observations)
        .set({ deletedAt: new Date().toISOString(), payloadJson: "{}" })
        .where(target).returning({ id: observations.id });
      return rows.length;
    });
  }

  softDeleteBefore(cutoffIso: string): Promise<number> {
    return this.redact(lt(observations.createdAt, cutoffIso));
  }

  softDeleteBySession(sessionId: string): Promise<number> {
    return this.redact(eq(observations.sessionId, sessionId));
  }

  async deleteBySession(sessionId: string): Promise<number> {
    const rows = await this.db
      .delete(observations)
      .where(eq(observations.sessionId, sessionId))
      .returning({ id: observations.id });
    return rows.length;
  }
}

export class DrizzleMessageRepository implements MessageRepository {
  constructor(private readonly db: DbExecutor) {}

  async insert(message: ExaminerMessageRecord): Promise<void> {
    await this.db.insert(examinerMessages).values({
      id: message.id,
      sessionId: message.sessionId,
      stage: message.stage,
      role: message.role,
      content: message.content,
      hintTier: message.hintTier,
      metaJson: message.metaJson,
      createdAt: message.createdAt,
      deletedAt: message.deletedAt,
    });
  }

  async listBySessionId(
    sessionId: string,
    options?: { includeDeleted?: boolean },
  ): Promise<ExaminerMessageRecord[]> {
    const rows = await this.db
      .select()
      .from(examinerMessages)
      .where(
        options?.includeDeleted
          ? eq(examinerMessages.sessionId, sessionId)
          : and(
              eq(examinerMessages.sessionId, sessionId),
              isNull(examinerMessages.deletedAt),
            ),
      )
      .orderBy(asc(examinerMessages.createdAt));
    return rows.map(mapMessageRow);
  }

  async softDeleteBySession(sessionId: string): Promise<number> {
    const nowIso = new Date().toISOString();
    const rows = await this.db
      .update(examinerMessages)
      .set({ deletedAt: nowIso, content: "[deleted]", metaJson: "{}" })
      .where(
        and(
          eq(examinerMessages.sessionId, sessionId),
          isNull(examinerMessages.deletedAt),
        ),
      )
      .returning({ id: examinerMessages.id });
    return rows.length;
  }

  async deleteBySession(sessionId: string): Promise<number> {
    const rows = await this.db
      .delete(examinerMessages)
      .where(eq(examinerMessages.sessionId, sessionId))
      .returning({ id: examinerMessages.id });
    return rows.length;
  }
}
