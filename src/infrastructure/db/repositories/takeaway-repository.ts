import { and, desc, eq } from "drizzle-orm";
import type { PersonalTakeawayRecord } from "@/core/contracts";
import type { TakeawayRepository } from "@/core/ports";
import { personalTakeaways } from "../schema";
import type { DbExecutor } from "./utils";

function mapTakeawayRow(
  row: typeof personalTakeaways.$inferSelect,
): PersonalTakeawayRecord {
  return {
    id: row.id,
    cardId: row.cardId,
    skillId: row.skillId ?? null,
    sessionId: row.sessionId ?? null,
    note: row.note,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class DrizzleTakeawayRepository implements TakeawayRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string): Promise<PersonalTakeawayRecord | null> {
    const rows = await this.db
      .select()
      .from(personalTakeaways)
      .where(eq(personalTakeaways.id, id))
      .limit(1);
    return rows[0] ? mapTakeawayRow(rows[0]) : null;
  }

  async list(options?: {
    cardId?: string;
    skillId?: string;
    sessionId?: string;
  }): Promise<PersonalTakeawayRecord[]> {
    const conditions = [];
    if (options?.cardId) {
      conditions.push(eq(personalTakeaways.cardId, options.cardId));
    }
    if (options?.skillId) {
      conditions.push(eq(personalTakeaways.skillId, options.skillId));
    }
    if (options?.sessionId) {
      conditions.push(eq(personalTakeaways.sessionId, options.sessionId));
    }
    const rows = await this.db
      .select()
      .from(personalTakeaways)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(personalTakeaways.updatedAt));
    return rows.map(mapTakeawayRow);
  }

  async upsert(item: PersonalTakeawayRecord): Promise<void> {
    await this.db
      .insert(personalTakeaways)
      .values({
        id: item.id,
        cardId: item.cardId,
        skillId: item.skillId,
        sessionId: item.sessionId,
        note: item.note,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      })
      .onConflictDoUpdate({
        target: personalTakeaways.id,
        set: {
          cardId: item.cardId,
          skillId: item.skillId,
          sessionId: item.sessionId,
          note: item.note,
          updatedAt: item.updatedAt,
        },
      });
  }

  async detachSession(sessionId: string): Promise<void> {
    await this.db
      .update(personalTakeaways)
      .set({ sessionId: null })
      .where(eq(personalTakeaways.sessionId, sessionId));
  }

  async deleteById(id: string): Promise<boolean> {
    const rows = await this.db
      .delete(personalTakeaways)
      .where(eq(personalTakeaways.id, id))
      .returning({ id: personalTakeaways.id });
    return rows.length > 0;
  }
}
