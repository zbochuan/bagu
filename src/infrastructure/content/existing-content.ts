import type { CardRecord } from "../../core/contracts/card";
import { type ExistingSnapshotMeta } from "../../core/content/planner";
import type { BaguDb } from "../db/client";
import { cardSkills, cardSnapshots, cards } from "../db/schema";

export async function loadExistingCards(db: BaguDb): Promise<CardRecord[]> {
  const cardRows = await db.select().from(cards);
  const skillLinks = await db.select().from(cardSkills);

  const skillIdsByCard = new Map<string, string[]>();
  for (const link of skillLinks) {
    const arr = skillIdsByCard.get(link.cardId) ?? [];
    arr.push(link.skillId);
    skillIdsByCard.set(link.cardId, arr);
  }

  return cardRows.map((row) => ({
    id: row.id,
    slug: row.slug,
    type: row.type as CardRecord["type"],
    title: row.title,
    domain: row.domain,
    difficulty: row.difficulty as CardRecord["difficulty"],
    tags: safeParseStringArray(row.tagsJson),
    source: row.source as CardRecord["source"],
    taskKey: row.taskKey,
    contentPath: row.contentPath,
    contentRevision: row.contentRevision,
    rubricRevision: row.rubricRevision,
    contentHash: row.contentHash,
    rubricHash: row.rubricHash,
    fixturesHash: row.fixturesHash,
    activeSnapshotDigest: row.activeSnapshotDigest,
    timeBudgetMin: row.timeBudgetMin,
    skillIds: skillIdsByCard.get(row.id) ?? [],
    cheatsheetRefs: safeParseStringArray(row.cheatsheetRefsJson),
    archivedAt: row.archivedAt ?? null,
    compatibilityFlag: Boolean(row.compatibilityFlag),
    updatedAt: row.updatedAt,
  }));
}

export async function loadExistingSnapshotMeta(
  db: BaguDb,
): Promise<ExistingSnapshotMeta[]> {
  const rows = await db
    .select({
      digest: cardSnapshots.digest,
      cardId: cardSnapshots.cardId,
      contentRevision: cardSnapshots.contentRevision,
      rubricRevision: cardSnapshots.rubricRevision,
      contentHash: cardSnapshots.contentHash,
      rubricHash: cardSnapshots.rubricHash,
      fixturesHash: cardSnapshots.fixturesHash,
    })
    .from(cardSnapshots);
  return rows;
}

function safeParseStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string")
      : [];
  } catch {
    return [];
  }
}
