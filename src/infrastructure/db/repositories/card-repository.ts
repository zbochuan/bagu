import { and, asc, eq, isNull, like, or } from "drizzle-orm";
import type {
  CardRecord,
  CardSnapshotPayload,
  CardSnapshotRecord,
  CardSource,
  CardType,
  Difficulty,
  SkillRecord,
} from "@/core/contracts";
import type {
  CardFilter,
  CardRepository,
  CardSnapshotRepository,
  SkillRepository,
} from "@/core/ports";
import { cards, cardSkills, cardSnapshots, skills } from "../schema";
import { parseJson, safeStringArray, type DbExecutor } from "./utils";

function mapCardRow(row: typeof cards.$inferSelect, skillIds: string[]): CardRecord {
  return {
    id: row.id,
    slug: row.slug,
    type: row.type as CardType,
    title: row.title,
    domain: row.domain,
    difficulty: row.difficulty as Difficulty,
    tags: safeStringArray(row.tagsJson),
    source: row.source as CardSource,
    taskKey: row.taskKey,
    contentPath: row.contentPath,
    contentRevision: row.contentRevision,
    rubricRevision: row.rubricRevision,
    contentHash: row.contentHash,
    rubricHash: row.rubricHash,
    fixturesHash: row.fixturesHash,
    activeSnapshotDigest: row.activeSnapshotDigest,
    timeBudgetMin: row.timeBudgetMin,
    skillIds,
    cheatsheetRefs: safeStringArray(row.cheatsheetRefsJson),
    archivedAt: row.archivedAt ?? null,
    compatibilityFlag: Boolean(row.compatibilityFlag),
    updatedAt: row.updatedAt,
  };
}

export class DrizzleCardRepository implements CardRepository {
  constructor(private readonly db: DbExecutor) {}

  private async loadSkillIds(cardId: string): Promise<string[]> {
    const rows = await this.db
      .select({ skillId: cardSkills.skillId })
      .from(cardSkills)
      .where(eq(cardSkills.cardId, cardId));
    return rows.map((r) => r.skillId);
  }

  private async loadSkillMap(): Promise<Map<string, string[]>> {
    const rows = await this.db.select().from(cardSkills);
    const map = new Map<string, string[]>();
    for (const r of rows) {
      const list = map.get(r.cardId) ?? [];
      list.push(r.skillId);
      map.set(r.cardId, list);
    }
    return map;
  }

  async findById(cardId: string): Promise<CardRecord | null> {
    const rows = await this.db
      .select()
      .from(cards)
      .where(eq(cards.id, cardId))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    const skillIds = await this.loadSkillIds(cardId);
    return mapCardRow(row, skillIds);
  }

  async findBySlug(slug: string): Promise<CardRecord | null> {
    const rows = await this.db
      .select()
      .from(cards)
      .where(eq(cards.slug, slug))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    const skillIds = await this.loadSkillIds(row.id);
    return mapCardRow(row, skillIds);
  }

  async list(filter?: CardFilter): Promise<CardRecord[]> {
    const conditions = [];
    if (!filter?.includeArchived) {
      conditions.push(isNull(cards.archivedAt));
    }
    if (filter?.type) {
      conditions.push(eq(cards.type, filter.type));
    }
    if (filter?.domain) {
      conditions.push(eq(cards.domain, filter.domain));
    }
    if (filter?.search?.trim()) {
      const q = `%${filter.search.trim()}%`;
      conditions.push(
        or(like(cards.title, q), like(cards.slug, q), like(cards.id, q)),
      );
    }

    const rows = await this.db
      .select()
      .from(cards)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(cards.type), asc(cards.title));

    const skillMap = await this.loadSkillMap();
    let result = rows.map((row) => mapCardRow(row, skillMap.get(row.id) ?? []));
    if (filter?.skillId) {
      result = result.filter((c) => c.skillIds.includes(filter.skillId!));
    }
    return result;
  }

  async upsert(card: CardRecord): Promise<void> {
    await this.db
      .insert(cards)
      .values({
        id: card.id,
        slug: card.slug,
        type: card.type,
        title: card.title,
        domain: card.domain,
        difficulty: card.difficulty,
        tagsJson: JSON.stringify(card.tags),
        source: card.source,
        taskKey: card.taskKey,
        contentPath: card.contentPath,
        contentRevision: card.contentRevision,
        rubricRevision: card.rubricRevision,
        contentHash: card.contentHash,
        rubricHash: card.rubricHash,
        fixturesHash: card.fixturesHash,
        activeSnapshotDigest: card.activeSnapshotDigest,
        timeBudgetMin: card.timeBudgetMin,
        cheatsheetRefsJson: JSON.stringify(card.cheatsheetRefs),
        archivedAt: card.archivedAt,
        compatibilityFlag: card.compatibilityFlag,
        updatedAt: card.updatedAt,
      })
      .onConflictDoUpdate({
        target: cards.id,
        set: {
          slug: card.slug,
          type: card.type,
          title: card.title,
          domain: card.domain,
          difficulty: card.difficulty,
          tagsJson: JSON.stringify(card.tags),
          source: card.source,
          taskKey: card.taskKey,
          contentPath: card.contentPath,
          contentRevision: card.contentRevision,
          rubricRevision: card.rubricRevision,
          contentHash: card.contentHash,
          rubricHash: card.rubricHash,
          fixturesHash: card.fixturesHash,
          activeSnapshotDigest: card.activeSnapshotDigest,
          timeBudgetMin: card.timeBudgetMin,
          cheatsheetRefsJson: JSON.stringify(card.cheatsheetRefs),
          archivedAt: card.archivedAt,
          compatibilityFlag: card.compatibilityFlag,
          updatedAt: card.updatedAt,
        },
      });
  }

  async setArchived(cardId: string, archivedAt: string | null): Promise<void> {
    await this.db
      .update(cards)
      .set({ archivedAt })
      .where(eq(cards.id, cardId));
  }

  async setCompatibilityFlag(cardId: string, flagged: boolean): Promise<void> {
    await this.db
      .update(cards)
      .set({ compatibilityFlag: flagged })
      .where(eq(cards.id, cardId));
  }
}

export class DrizzleCardSnapshotRepository implements CardSnapshotRepository {
  constructor(private readonly db: DbExecutor) {}

  private mapRow(row: typeof cardSnapshots.$inferSelect): CardSnapshotRecord {
    return {
      digest: row.digest,
      cardId: row.cardId,
      contentRevision: row.contentRevision,
      rubricRevision: row.rubricRevision,
      contentHash: row.contentHash,
      rubricHash: row.rubricHash,
      fixturesHash: row.fixturesHash,
      payload: parseJson<CardSnapshotPayload>(
        row.payloadJson,
        {} as CardSnapshotPayload,
      ),
      createdAt: row.createdAt,
    };
  }

  async findByDigest(digest: string): Promise<CardSnapshotRecord | null> {
    const rows = await this.db
      .select()
      .from(cardSnapshots)
      .where(eq(cardSnapshots.digest, digest))
      .limit(1);
    return rows[0] ? this.mapRow(rows[0]) : null;
  }

  async insertIfAbsent(snapshot: CardSnapshotRecord): Promise<void> {
    await this.db
      .insert(cardSnapshots)
      .values({
        digest: snapshot.digest,
        cardId: snapshot.cardId,
        contentRevision: snapshot.contentRevision,
        rubricRevision: snapshot.rubricRevision,
        contentHash: snapshot.contentHash,
        rubricHash: snapshot.rubricHash,
        fixturesHash: snapshot.fixturesHash,
        payloadJson: JSON.stringify(snapshot.payload),
        createdAt: snapshot.createdAt,
      })
      .onConflictDoNothing({ target: cardSnapshots.digest });
  }

  async listByCardId(cardId: string): Promise<CardSnapshotRecord[]> {
    const rows = await this.db
      .select()
      .from(cardSnapshots)
      .where(eq(cardSnapshots.cardId, cardId))
      .orderBy(asc(cardSnapshots.contentRevision), asc(cardSnapshots.rubricRevision));
    return rows.map((r) => this.mapRow(r));
  }
}

export class DrizzleSkillRepository implements SkillRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(skillId: string): Promise<SkillRecord | null> {
    const rows = await this.db
      .select()
      .from(skills)
      .where(eq(skills.id, skillId))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      domain: row.domain,
      description: row.description,
      createdAt: row.createdAt,
    };
  }

  async list(): Promise<SkillRecord[]> {
    const rows = await this.db.select().from(skills).orderBy(asc(skills.id));
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      domain: row.domain,
      description: row.description,
      createdAt: row.createdAt,
    }));
  }

  async upsert(skill: SkillRecord): Promise<void> {
    await this.db
      .insert(skills)
      .values({
        id: skill.id,
        name: skill.name,
        domain: skill.domain,
        description: skill.description,
        createdAt: skill.createdAt,
      })
      .onConflictDoUpdate({
        target: skills.id,
        set: {
          name: skill.name,
          domain: skill.domain,
          description: skill.description,
        },
      });
  }

  async replaceCardSkills(cardId: string, skillIds: string[]): Promise<void> {
    await this.db.delete(cardSkills).where(eq(cardSkills.cardId, cardId));
    const unique = [...new Set(skillIds)];
    for (const skillId of unique) {
      await this.db
        .insert(cardSkills)
        .values({ cardId, skillId })
        .onConflictDoNothing();
    }
  }

  async getSkillIdsForCard(cardId: string): Promise<string[]> {
    const rows = await this.db
      .select({ skillId: cardSkills.skillId })
      .from(cardSkills)
      .where(eq(cardSkills.cardId, cardId));
    return rows.map((r) => r.skillId);
  }
}
