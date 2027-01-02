import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import {
  createDb,
  ensureSchema,
  type BaguDbHandle,
} from "@/infrastructure/db/client";
import {
  cardSnapshots,
  cards,
  fsrsReviewLogs,
  fsrsStates,
  reviewItems,
  sessions,
  skills,
} from "@/infrastructure/db/schema";

const EXPECTED_TABLES = [
  "cards",
  "skills",
  "card_skills",
  "card_snapshots",
  "review_items",
  "fsrs_states",
  "fsrs_review_logs",
  "sessions",
  "observations",
  "examiner_messages",
  "assessments",
  "weakness_items",
  "personal_takeaways",
  "app_settings",
  "sync_meta",
];

let handlesToClose: BaguDbHandle[] = [];
let tempDirs: string[] = [];

afterEach(() => {
  for (const h of handlesToClose) {
    h.close();
  }
  handlesToClose = [];
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  tempDirs = [];
});

async function seedMinimalSessionGraph(handle: BaguDbHandle) {
  const now = "2026-12-28T05:00:00.000Z";
  await handle.db.insert(cards).values({
    id: "attention.self",
    slug: "self-attention",
    type: "ai_coding",
    title: "Scaled Dot-Product Self-Attention",
    domain: "transformers",
    difficulty: "medium",
    tagsJson: JSON.stringify(["attention"]),
    source: "seed",
    taskKey: "attention.self",
    contentPath: "content/ai-coding/self-attention.md",
    contentRevision: 1,
    rubricRevision: 1,
    contentHash: "hash-c",
    rubricHash: "hash-r",
    fixturesHash: "hash-f",
    activeSnapshotDigest: "snap-1",
    timeBudgetMin: 20,
    cheatsheetRefsJson: "[]",
    archivedAt: null,
    compatibilityFlag: false,
    updatedAt: now,
  });

  await handle.db.insert(skills).values({
    id: "tensor.mask_broadcast",
    name: "Tensor Mask Broadcasting",
    domain: "transformers",
    description: "Broadcast attention masks correctly.",
    createdAt: now,
  });

  await handle.db.insert(cardSnapshots).values({
    digest: "snap-1",
    cardId: "attention.self",
    contentRevision: 1,
    rubricRevision: 1,
    contentHash: "hash-c",
    rubricHash: "hash-r",
    fixturesHash: "hash-f",
    payloadJson: "{}",
    createdAt: now,
  });

  await handle.db.insert(reviewItems).values({
    id: "ri-1",
    cardId: "attention.self",
    skillId: "tensor.mask_broadcast",
    taskKey: "attention.self",
    targetType: "card",
    prompt: "Implement self-attention.",
    successCondition: "Pass all fixtures.",
    compatibleSnapshotDigest: "snap-1",
    status: "active",
    version: 1,
    createdAt: now,
    updatedAt: now,
  });

  await handle.db.insert(fsrsStates).values({
    reviewItemId: "ri-1",
    state: "new",
    due: now,
    stability: 0,
    difficulty: 0,
    elapsedDays: 0,
    scheduledDays: 0,
    learningSteps: 0,
    reps: 0,
    lapses: 0,
    lastReview: null,
    schedulerVersion: "ts-fsrs@6.0.1",
    schedulerConfigJson: "{}",
    version: 1,
    updatedAt: now,
  });

  await handle.db.insert(sessions).values({
    id: "sess-1",
    cardId: "attention.self",
    snapshotDigest: "snap-1",
    reviewItemId: "ri-1",
    parentSessionId: null,
    mode: "practice",
    strictness: "standard",
    assistLevel: "L2",
    stage: "COMPLETED",
    pausedFromStage: null,
    endReason: "ac",
    version: 1,
    draftCode: "",
    draftAnswer: "",
    solutionExposed: false,
    pendingOperationId: null,
    elapsedSeconds: 120,
    aiSuggestedRating: "good",
    userFinalRating: "good",
    debriefSummaryJson: null,
    startedAt: now,
    endedAt: now,
    updatedAt: now,
  });
}

describe("SQLite + Drizzle schema", () => {
  it("initializes all required tables idempotently on :memory:", async () => {
    const handle = createDb(":memory:");
    handlesToClose.push(handle);

    await ensureSchema(handle.db);
    await ensureSchema(handle.db);

    const rows = await handle.db.all<{ name: string }>(
      sql.raw("SELECT name FROM sqlite_master WHERE type = 'table'"),
    );
    const names = new Set(rows.map((r) => r.name));
    for (const table of EXPECTED_TABLES) {
      expect(names.has(table), `Missing table ${table}`).toBe(true);
    }
  });

  it("enforces WAL mode, foreign keys, and UNIQUE(session_id, review_item_id) on file DB", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bagu-db-"));
    tempDirs.push(dir);
    const handle = createDb(path.join(dir, "bagu.db"));
    handlesToClose.push(handle);

    await ensureSchema(handle.db);

    const wal = await handle.db.all<{ journal_mode: string }>(
      sql.raw("PRAGMA journal_mode;"),
    );
    expect(wal[0]?.journal_mode).toBe("wal");

    const fk = await handle.db.all<{ foreign_keys: number }>(
      sql.raw("PRAGMA foreign_keys;"),
    );
    expect(fk[0]?.foreign_keys).toBe(1);

    await seedMinimalSessionGraph(handle);

    const now = "2026-12-28T05:05:00.000Z";
    await handle.db.insert(fsrsReviewLogs).values({
      id: "log-1",
      sessionId: "sess-1",
      reviewItemId: "ri-1",
      rating: "good",
      reviewedAt: now,
      priorStateJson: "{}",
      nextStateJson: "{}",
      scheduledDays: 1,
      elapsedDays: 0,
      schedulerVersion: "ts-fsrs@6.0.1",
      schedulerConfigJson: "{}",
    });

    await expect(
      handle.db.insert(fsrsReviewLogs).values({
        id: "log-2",
        sessionId: "sess-1",
        reviewItemId: "ri-1",
        rating: "easy",
        reviewedAt: now,
        priorStateJson: "{}",
        nextStateJson: "{}",
        scheduledDays: 4,
        elapsedDays: 0,
        schedulerVersion: "ts-fsrs@6.0.1",
        schedulerConfigJson: "{}",
      }),
    ).rejects.toThrow();

    await expect(
      handle.db.insert(fsrsStates).values({
        reviewItemId: "missing-review-item",
        state: "new",
        due: now,
        stability: 0,
        difficulty: 0,
        elapsedDays: 0,
        scheduledDays: 0,
        learningSteps: 0,
        reps: 0,
        lapses: 0,
        lastReview: null,
        schedulerVersion: "ts-fsrs@6.0.1",
        schedulerConfigJson: "{}",
        version: 1,
        updatedAt: now,
      }),
    ).rejects.toThrow();
  });
});

it("upgrades a pre-takeaway workspace without losing sessions", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bagu-upgrade-"));
  tempDirs.push(dir);
  const file = path.join(dir, "old.db");
  const old = createDb(file);
  try {
    await ensureSchema(old.db);
    await seedMinimalSessionGraph(old);
    // The alpha schema predates the personal_takeaways table and its indexes.
    await old.client.execute("DROP TABLE personal_takeaways");
  } finally {
    old.close();
  }
  const reopened = createDb(file);
  handlesToClose.push(reopened);
  const before = await reopened.db.select().from(sessions);
  expect(before).toHaveLength(1);
  await ensureSchema(reopened.db);
  expect(await reopened.db.select().from(sessions)).toEqual(before);
  expect((await reopened.client.execute("SELECT * FROM personal_takeaways")).rows).toEqual([]);
  expect((await reopened.client.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
});

it("allows two handles to open the same older database during the retry migration", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bagu-upgrade-"));
  tempDirs.push(dir);
  const file = path.join(dir, "old.db");
  const first = createDb(file);
  handlesToClose.push(first);
  await ensureSchema(first.db);
  await seedMinimalSessionGraph(first);
  const before = await first.db.select().from(sessions);
  await first.client.execute("ALTER TABLE sessions DROP COLUMN retry_after_reveal");
  const second = createDb(file);
  handlesToClose.push(second);
  await Promise.all([ensureSchema(first.db), ensureSchema(second.db)]);
  expect(await second.db.select().from(sessions)).toEqual(before);
});
