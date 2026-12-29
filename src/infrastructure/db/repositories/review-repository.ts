import { and, asc, desc, eq, gt, inArray, lte, or } from "drizzle-orm";
import type {
  FsrsCardState,
  FsrsRating,
  FsrsReviewLogRecord,
  FsrsStateRecord,
  ReviewItem,
  ReviewItemStatus,
  ReviewItemTargetType,
} from "@/core/contracts";
import type { FsrsRepository, ReviewItemRepository } from "@/core/ports";
import { fsrsReviewLogs, fsrsStates, reviewItems } from "../schema";
import type { DbExecutor } from "./utils";

function mapReviewItemRow(row: typeof reviewItems.$inferSelect): ReviewItem {
  return {
    id: row.id,
    cardId: row.cardId,
    skillId: row.skillId ?? null,
    taskKey: row.taskKey,
    targetType: row.targetType as ReviewItemTargetType,
    prompt: row.prompt,
    successCondition: row.successCondition,
    compatibleSnapshotDigest: row.compatibleSnapshotDigest ?? null,
    status: row.status as ReviewItemStatus,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapFsrsStateRow(row: typeof fsrsStates.$inferSelect): FsrsStateRecord {
  return {
    reviewItemId: row.reviewItemId,
    state: row.state as FsrsCardState,
    due: row.due,
    stability: row.stability,
    difficulty: row.difficulty,
    elapsedDays: row.elapsedDays,
    scheduledDays: row.scheduledDays,
    learningSteps: row.learningSteps,
    reps: row.reps,
    lapses: row.lapses,
    lastReview: row.lastReview ?? null,
    schedulerVersion: row.schedulerVersion,
    schedulerConfigJson: row.schedulerConfigJson,
    version: row.version,
    updatedAt: row.updatedAt,
  };
}

function mapFsrsLogRow(
  row: typeof fsrsReviewLogs.$inferSelect,
): FsrsReviewLogRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    reviewItemId: row.reviewItemId,
    rating: row.rating as FsrsRating,
    reviewedAt: row.reviewedAt,
    priorStateJson: row.priorStateJson,
    nextStateJson: row.nextStateJson,
    scheduledDays: row.scheduledDays,
    elapsedDays: row.elapsedDays,
    schedulerVersion: row.schedulerVersion,
    schedulerConfigJson: row.schedulerConfigJson,
  };
}

export class DrizzleReviewItemRepository implements ReviewItemRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string): Promise<ReviewItem | null> {
    const rows = await this.db
      .select()
      .from(reviewItems)
      .where(eq(reviewItems.id, id))
      .limit(1);
    return rows[0] ? mapReviewItemRow(rows[0]) : null;
  }

  async findActiveByTaskKey(taskKey: string): Promise<ReviewItem | null> {
    const rows = await this.db
      .select()
      .from(reviewItems)
      .where(
        and(eq(reviewItems.taskKey, taskKey), eq(reviewItems.status, "active")),
      )
      .limit(1);
    return rows[0] ? mapReviewItemRow(rows[0]) : null;
  }

  async listByCardId(cardId: string): Promise<ReviewItem[]> {
    const rows = await this.db
      .select()
      .from(reviewItems)
      .where(eq(reviewItems.cardId, cardId))
      .orderBy(asc(reviewItems.createdAt));
    return rows.map(mapReviewItemRow);
  }

  async listDue(
    nowIso: string,
    limit = -1,
  ): Promise<Array<ReviewItem & { fsrsState: FsrsStateRecord }>> {
    const rows = await this.db
      .select({
        item: reviewItems,
        state: fsrsStates,
      })
      .from(reviewItems)
      .innerJoin(fsrsStates, eq(reviewItems.id, fsrsStates.reviewItemId))
      // Sync gives every new card a due timestamp. Only explicit skill tasks
      // and graded cards belong in the queue. Filter before applying the limit.
      .where(and(
        eq(reviewItems.status, "active"),
        lte(fsrsStates.due, nowIso),
        or(gt(fsrsStates.reps, 0), eq(reviewItems.targetType, "skill_task")),
      ))
      .orderBy(asc(fsrsStates.due))
      .limit(limit);

    return rows.map((r) => ({
      ...mapReviewItemRow(r.item),
      fsrsState: mapFsrsStateRow(r.state),
    }));
  }

  async reviewedCardIds(): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ cardId: reviewItems.cardId })
      .from(reviewItems)
      .innerJoin(fsrsStates, eq(reviewItems.id, fsrsStates.reviewItemId))
      .where(and(eq(reviewItems.targetType, "card"), gt(fsrsStates.reps, 0)));
    return rows.map((r) => r.cardId);
  }

  async listByStatus(status: ReviewItemStatus): Promise<ReviewItem[]> {
    const rows = await this.db
      .select()
      .from(reviewItems)
      .where(eq(reviewItems.status, status))
      .orderBy(asc(reviewItems.createdAt));
    return rows.map(mapReviewItemRow);
  }

  async listAll(): Promise<ReviewItem[]> {
    const rows = await this.db
      .select()
      .from(reviewItems)
      .orderBy(asc(reviewItems.createdAt));
    return rows.map(mapReviewItemRow);
  }

  async upsert(item: ReviewItem): Promise<void> {
    await this.db
      .insert(reviewItems)
      .values({
        id: item.id,
        cardId: item.cardId,
        skillId: item.skillId,
        taskKey: item.taskKey,
        targetType: item.targetType,
        prompt: item.prompt,
        successCondition: item.successCondition,
        compatibleSnapshotDigest: item.compatibleSnapshotDigest,
        status: item.status,
        version: item.version,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      })
      .onConflictDoUpdate({
        target: reviewItems.id,
        set: {
          skillId: item.skillId,
          taskKey: item.taskKey,
          targetType: item.targetType,
          prompt: item.prompt,
          successCondition: item.successCondition,
          compatibleSnapshotDigest: item.compatibleSnapshotDigest,
          status: item.status,
          version: item.version,
          updatedAt: item.updatedAt,
        },
      });
  }

  async updateStatus(
    id: string,
    status: ReviewItemStatus,
    updatedAt: string,
  ): Promise<void> {
    await this.db
      .update(reviewItems)
      .set({ status, updatedAt })
      .where(eq(reviewItems.id, id));
  }

  async updateStatusForCard(
    cardId: string,
    status: ReviewItemStatus,
    updatedAt: string,
  ): Promise<void> {
    await this.db
      .update(reviewItems)
      .set({ status, updatedAt })
      .where(eq(reviewItems.cardId, cardId));
  }
}

export class DrizzleFsrsRepository implements FsrsRepository {
  constructor(private readonly db: DbExecutor) {}

  async getState(reviewItemId: string): Promise<FsrsStateRecord | null> {
    const rows = await this.db
      .select()
      .from(fsrsStates)
      .where(eq(fsrsStates.reviewItemId, reviewItemId))
      .limit(1);
    return rows[0] ? mapFsrsStateRow(rows[0]) : null;
  }

  async upsertState(state: FsrsStateRecord): Promise<void> {
    await this.db
      .insert(fsrsStates)
      .values({
        reviewItemId: state.reviewItemId,
        state: state.state,
        due: state.due,
        stability: state.stability,
        difficulty: state.difficulty,
        elapsedDays: state.elapsedDays,
        scheduledDays: state.scheduledDays,
        learningSteps: state.learningSteps,
        reps: state.reps,
        lapses: state.lapses,
        lastReview: state.lastReview,
        schedulerVersion: state.schedulerVersion,
        schedulerConfigJson: state.schedulerConfigJson,
        version: state.version,
        updatedAt: state.updatedAt,
      })
      .onConflictDoUpdate({
        target: fsrsStates.reviewItemId,
        set: {
          state: state.state,
          due: state.due,
          stability: state.stability,
          difficulty: state.difficulty,
          elapsedDays: state.elapsedDays,
          scheduledDays: state.scheduledDays,
          learningSteps: state.learningSteps,
          reps: state.reps,
          lapses: state.lapses,
          lastReview: state.lastReview,
          schedulerVersion: state.schedulerVersion,
          schedulerConfigJson: state.schedulerConfigJson,
          version: state.version,
          updatedAt: state.updatedAt,
        },
      });
  }

  async findLogBySessionAndItem(
    sessionId: string,
    reviewItemId: string,
  ): Promise<FsrsReviewLogRecord | null> {
    const rows = await this.db
      .select()
      .from(fsrsReviewLogs)
      .where(
        and(
          eq(fsrsReviewLogs.sessionId, sessionId),
          eq(fsrsReviewLogs.reviewItemId, reviewItemId),
        ),
      )
      .limit(1);
    return rows[0] ? mapFsrsLogRow(rows[0]) : null;
  }

  async deleteLogsForSession(sessionId: string): Promise<void> {
    await this.db.delete(fsrsReviewLogs).where(eq(fsrsReviewLogs.sessionId, sessionId));
  }

  async appendLog(log: FsrsReviewLogRecord): Promise<void> {
    await this.db.insert(fsrsReviewLogs).values({
      id: log.id,
      sessionId: log.sessionId,
      reviewItemId: log.reviewItemId,
      rating: log.rating,
      reviewedAt: log.reviewedAt,
      priorStateJson: log.priorStateJson,
      nextStateJson: log.nextStateJson,
      scheduledDays: log.scheduledDays,
      elapsedDays: log.elapsedDays,
      schedulerVersion: log.schedulerVersion,
      schedulerConfigJson: log.schedulerConfigJson,
    });
  }

  async listLogs(options?: {
    reviewItemId?: string;
    limit?: number;
  }): Promise<FsrsReviewLogRecord[]> {
    const limit = options?.limit ?? 100;
    const rows = await this.db
      .select()
      .from(fsrsReviewLogs)
      .where(
        options?.reviewItemId
          ? eq(fsrsReviewLogs.reviewItemId, options.reviewItemId)
          : undefined,
      )
      .orderBy(desc(fsrsReviewLogs.reviewedAt))
      .limit(limit);
    return rows.map(mapFsrsLogRow);
  }

  async listLogsByRatings(
    ratings: FsrsRating[],
  ): Promise<FsrsReviewLogRecord[]> {
    if (ratings.length === 0) return [];
    const rows = await this.db
      .select()
      .from(fsrsReviewLogs)
      .where(inArray(fsrsReviewLogs.rating, ratings))
      .orderBy(desc(fsrsReviewLogs.reviewedAt));
    return rows.map(mapFsrsLogRow);
  }
}
