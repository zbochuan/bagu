import { desc, eq } from "drizzle-orm";
import {
  CardSnapshotPayloadSchema,
  type CardSnapshotRecord,
} from "../../core/contracts/card";
import type { BaguDb } from "../db/client";
import { cardSnapshots, cards } from "../db/schema";

function mapSnapshotRow(
  row: typeof cardSnapshots.$inferSelect,
): CardSnapshotRecord {
  const payload = CardSnapshotPayloadSchema.parse(JSON.parse(row.payloadJson));
  return {
    digest: row.digest,
    cardId: row.cardId,
    contentRevision: row.contentRevision,
    rubricRevision: row.rubricRevision,
    contentHash: row.contentHash,
    rubricHash: row.rubricHash,
    fixturesHash: row.fixturesHash,
    payload,
    createdAt: row.createdAt,
  };
}

export async function resolveCardSnapshot(
  db: BaguDb,
  digest: string,
): Promise<CardSnapshotRecord | null> {
  const rows = await db
    .select()
    .from(cardSnapshots)
    .where(eq(cardSnapshots.digest, digest))
    .limit(1);
  const row = rows[0];
  return row ? mapSnapshotRow(row) : null;
}

export async function resolveActiveCardSnapshot(
  db: BaguDb,
  cardId: string,
): Promise<CardSnapshotRecord | null> {
  const cardRows = await db
    .select({ activeSnapshotDigest: cards.activeSnapshotDigest })
    .from(cards)
    .where(eq(cards.id, cardId))
    .limit(1);
  const card = cardRows[0];
  if (!card) return null;
  return resolveCardSnapshot(db, card.activeSnapshotDigest);
}

export async function listCardSnapshots(
  db: BaguDb,
  cardId: string,
): Promise<CardSnapshotRecord[]> {
  const rows = await db
    .select()
    .from(cardSnapshots)
    .where(eq(cardSnapshots.cardId, cardId))
    .orderBy(desc(cardSnapshots.contentRevision), desc(cardSnapshots.rubricRevision));
  return rows.map(mapSnapshotRow);
}
