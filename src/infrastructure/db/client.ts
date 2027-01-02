import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { sql } from "drizzle-orm";
import { schema, type BaguSchema } from "./schema";

export type BaguDb = LibSQLDatabase<BaguSchema>;

export interface BaguDbHandle {
  db: BaguDb;
  client: Client;
  dbPath: string;
  isMemory: boolean;
  close: () => void;
}

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS cards (
    id TEXT PRIMARY KEY NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    domain TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    tags_json TEXT NOT NULL DEFAULT '[]',
    source TEXT NOT NULL DEFAULT 'seed',
    task_key TEXT NOT NULL,
    content_path TEXT NOT NULL,
    content_revision INTEGER NOT NULL,
    rubric_revision INTEGER NOT NULL,
    content_hash TEXT NOT NULL,
    rubric_hash TEXT NOT NULL,
    fixtures_hash TEXT NOT NULL,
    active_snapshot_digest TEXT NOT NULL,
    time_budget_min INTEGER NOT NULL DEFAULT 15,
    cheatsheet_refs_json TEXT NOT NULL DEFAULT '[]',
    archived_at TEXT,
    compatibility_flag INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_cards_type_domain ON cards (type, domain)`,
  `CREATE INDEX IF NOT EXISTS idx_cards_task_key ON cards (task_key)`,
  `CREATE INDEX IF NOT EXISTS idx_cards_archived_at ON cards (archived_at)`,

  `CREATE TABLE IF NOT EXISTS skills (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    domain TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_skills_domain ON skills (domain)`,

  `CREATE TABLE IF NOT EXISTS card_skills (
    card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE RESTRICT,
    skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE RESTRICT,
    PRIMARY KEY (card_id, skill_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_card_skills_skill_id ON card_skills (skill_id)`,

  `CREATE TABLE IF NOT EXISTS card_snapshots (
    digest TEXT PRIMARY KEY NOT NULL,
    card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE RESTRICT,
    content_revision INTEGER NOT NULL,
    rubric_revision INTEGER NOT NULL,
    content_hash TEXT NOT NULL,
    rubric_hash TEXT NOT NULL,
    fixtures_hash TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_card_snapshots_card_rev ON card_snapshots (card_id, content_revision, rubric_revision)`,

  `CREATE TABLE IF NOT EXISTS review_items (
    id TEXT PRIMARY KEY NOT NULL,
    card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE RESTRICT,
    skill_id TEXT REFERENCES skills(id) ON DELETE RESTRICT,
    task_key TEXT NOT NULL,
    target_type TEXT NOT NULL,
    prompt TEXT NOT NULL,
    success_condition TEXT NOT NULL,
    compatible_snapshot_digest TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_review_items_card_id ON review_items (card_id)`,
  `CREATE INDEX IF NOT EXISTS idx_review_items_task_key_status ON review_items (task_key, status)`,
  `CREATE INDEX IF NOT EXISTS idx_review_items_skill_id ON review_items (skill_id)`,

  `CREATE TABLE IF NOT EXISTS fsrs_states (
    review_item_id TEXT PRIMARY KEY NOT NULL REFERENCES review_items(id) ON DELETE RESTRICT,
    state TEXT NOT NULL,
    due TEXT NOT NULL,
    stability REAL NOT NULL DEFAULT 0,
    difficulty REAL NOT NULL DEFAULT 0,
    elapsed_days REAL NOT NULL DEFAULT 0,
    scheduled_days REAL NOT NULL DEFAULT 0,
    learning_steps INTEGER NOT NULL DEFAULT 0,
    reps INTEGER NOT NULL DEFAULT 0,
    lapses INTEGER NOT NULL DEFAULT 0,
    last_review TEXT,
    scheduler_version TEXT NOT NULL,
    scheduler_config_json TEXT NOT NULL DEFAULT '{}',
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_fsrs_states_due ON fsrs_states (due)`,

  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY NOT NULL,
    card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE RESTRICT,
    snapshot_digest TEXT NOT NULL REFERENCES card_snapshots(digest) ON DELETE RESTRICT,
    review_item_id TEXT REFERENCES review_items(id) ON DELETE RESTRICT,
    parent_session_id TEXT,
    retry_after_reveal INTEGER NOT NULL DEFAULT 0,
    cleared_l1 INTEGER NOT NULL DEFAULT 0,
    mode TEXT NOT NULL,
    strictness TEXT NOT NULL,
    assist_level TEXT NOT NULL,
    stage TEXT NOT NULL,
    paused_from_stage TEXT,
    end_reason TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    draft_code TEXT NOT NULL DEFAULT '',
    draft_answer TEXT NOT NULL DEFAULT '',
    solution_exposed INTEGER NOT NULL DEFAULT 0,
    pending_operation_id TEXT,
    elapsed_seconds INTEGER NOT NULL DEFAULT 0,
    ai_suggested_rating TEXT,
    user_final_rating TEXT,
    debrief_summary_json TEXT,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_card_id ON sessions (card_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_stage ON sessions (stage)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_started_at ON sessions (started_at)`,

  `CREATE TABLE IF NOT EXISTS fsrs_review_logs (
    id TEXT PRIMARY KEY NOT NULL,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE RESTRICT,
    review_item_id TEXT NOT NULL REFERENCES review_items(id) ON DELETE RESTRICT,
    rating TEXT NOT NULL,
    reviewed_at TEXT NOT NULL,
    prior_state_json TEXT NOT NULL,
    next_state_json TEXT NOT NULL,
    scheduled_days REAL NOT NULL,
    elapsed_days REAL NOT NULL,
    scheduler_version TEXT NOT NULL,
    scheduler_config_json TEXT NOT NULL DEFAULT '{}'
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_fsrs_review_logs_session_item ON fsrs_review_logs (session_id, review_item_id)`,
  `CREATE INDEX IF NOT EXISTS idx_fsrs_review_logs_item ON fsrs_review_logs (review_item_id)`,
  `CREATE INDEX IF NOT EXISTS idx_fsrs_review_logs_reviewed_at ON fsrs_review_logs (reviewed_at)`,

  `CREATE TABLE IF NOT EXISTS observations (
    id TEXT PRIMARY KEY NOT NULL,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE RESTRICT,
    card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE RESTRICT,
    event_type TEXT NOT NULL,
    payload_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    deleted_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_observations_session_created ON observations (session_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_observations_card_type ON observations (card_id, event_type)`,

  `CREATE TABLE IF NOT EXISTS examiner_messages (
    id TEXT PRIMARY KEY NOT NULL,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE RESTRICT,
    stage TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    hint_tier TEXT,
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    deleted_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_examiner_messages_session_created ON examiner_messages (session_id, created_at)`,

  `CREATE TABLE IF NOT EXISTS assessments (
    id TEXT PRIMARY KEY NOT NULL,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE RESTRICT,
    card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE RESTRICT,
    rubric_revision INTEGER NOT NULL,
    criterion_id TEXT NOT NULL,
    skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE RESTRICT,
    verdict TEXT NOT NULL,
    evidence_ids_json TEXT NOT NULL DEFAULT '[]',
    assistance_used_json TEXT NOT NULL DEFAULT '[]',
    confidence REAL,
    rationale TEXT NOT NULL DEFAULT '',
    evaluator_type TEXT NOT NULL,
    evaluator_model TEXT,
    prompt_version TEXT,
    required INTEGER NOT NULL DEFAULT 1,
    evidence_invalidated INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_assessments_session_id ON assessments (session_id)`,
  `CREATE INDEX IF NOT EXISTS idx_assessments_skill_id ON assessments (skill_id)`,
  `CREATE INDEX IF NOT EXISTS idx_assessments_card_criterion ON assessments (card_id, criterion_id)`,

  `CREATE TABLE IF NOT EXISTS weakness_items (
    id TEXT PRIMARY KEY NOT NULL,
    skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE RESTRICT,
    task_key TEXT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'proposed',
    evidence_count INTEGER NOT NULL DEFAULT 0,
    distinct_attempt_count INTEGER NOT NULL DEFAULT 0,
    severity_score REAL NOT NULL DEFAULT 0,
    latest_session_id TEXT REFERENCES sessions(id) ON DELETE RESTRICT,
    supporting_assessment_ids_json TEXT NOT NULL DEFAULT '[]',
    proposed_review_item_id TEXT REFERENCES review_items(id) ON DELETE RESTRICT,
    first_seen_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_weakness_items_skill_id ON weakness_items (skill_id)`,
  `CREATE INDEX IF NOT EXISTS idx_weakness_items_status ON weakness_items (status)`,

  `CREATE TABLE IF NOT EXISTS personal_takeaways (
    id TEXT PRIMARY KEY NOT NULL,
    card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE RESTRICT,
    skill_id TEXT REFERENCES skills(id) ON DELETE RESTRICT,
    session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL,
    note TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_personal_takeaways_card_id ON personal_takeaways (card_id)`,
  `CREATE INDEX IF NOT EXISTS idx_personal_takeaways_skill_id ON personal_takeaways (skill_id)`,
  `CREATE INDEX IF NOT EXISTS idx_personal_takeaways_session_id ON personal_takeaways (session_id)`,

  `CREATE TABLE IF NOT EXISTS app_settings (
    id TEXT PRIMARY KEY NOT NULL,
    privacy_policy TEXT NOT NULL DEFAULT 'local_only',
    default_mode TEXT NOT NULL DEFAULT 'practice',
    default_strictness TEXT NOT NULL DEFAULT 'standard',
    default_assist_level TEXT NOT NULL DEFAULT 'L2',
    retention_days INTEGER NOT NULL DEFAULT 180,
    active_provider_id TEXT,
    providers_json TEXT NOT NULL DEFAULT '[]',
    vim_enabled INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS sync_meta (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
];

function resolveDbUrl(dbPath: string): { url: string; isMemory: boolean } {
  if (dbPath === ":memory:") {
    return { url: ":memory:", isMemory: true };
  }
  if (dbPath.startsWith("file:")) {
    const filePath = dbPath.slice("file:".length);
    if (filePath && filePath !== ":memory:") {
      fs.mkdirSync(path.dirname(path.resolve(filePath)), { recursive: true });
    }
    return { url: dbPath, isMemory: false };
  }
  const resolved = path.resolve(dbPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  return { url: `file:${resolved}`, isMemory: false };
}

export function createDb(dbPath?: string): BaguDbHandle {
  const effectivePath =
    dbPath ??
    process.env.BAGU_DB_PATH ??
    path.join(process.cwd(), "data", "bagu.db");
  const { url, isMemory } = resolveDbUrl(effectivePath);
  const client = createClient({ url });
  const db = drizzle(client, { schema });
  return {
    db,
    client,
    dbPath: effectivePath,
    isMemory,
    close: () => {
      client.close();
    },
  };
}

// Original workspaces and backups only linked the retry to a disposable draft.
// A cleared reveal still counts. A later reveal cannot disqualify earlier work.
// Only consult explicit local grading tags if the original draft is already gone.
export const backfillRevealedRetries = sql`
  UPDATE sessions SET retry_after_reveal = 1
  WHERE parent_session_id IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM observations
      WHERE session_id = sessions.parent_session_id AND event_type = 'solution_reveal'
        AND created_at <= sessions.started_at
    ) OR (
      NOT EXISTS (SELECT 1 FROM sessions AS parent WHERE parent.id = sessions.parent_session_id)
      AND EXISTS (
        SELECT 1 FROM assessments AS a, json_each(a.assistance_used_json) AS tag
        WHERE a.session_id = sessions.id AND a.evaluator_type IN ('manual', 'static')
          AND tag.value = 'retry after reveal'
      )
    )
  )`;

// A synchronous SQLite lock wait would block the other local opener's commit.
// Serialize setup in this process and check the column under a write lock for other processes.
let schemaQueue = Promise.resolve();
export function ensureSchema(db: BaguDb): Promise<void> {
  const ready = schemaQueue.then(() => initializeSchema(db));
  schemaQueue = ready.catch(() => {});
  return ready;
}

async function initializeSchema(db: BaguDb): Promise<void> {
  await db.run(sql.raw("PRAGMA foreign_keys = ON;"));
  await db.run(sql.raw("PRAGMA busy_timeout = 5000;"));
  // WAL is only persistent on file-backed SQLite databases; ignore on :memory:
  const modeResult = await db.all<{ journal_mode?: string }>(
    sql.raw("PRAGMA journal_mode = WAL;"),
  );
  void modeResult;

  for (const statement of SCHEMA_STATEMENTS) {
    await db.run(sql.raw(statement));
  }
  await db.transaction(async tx => {
    const columns = await tx.all<{ name: string }>(sql`PRAGMA table_info(sessions)`);
    if (!columns.some(column => column.name === "retry_after_reveal")) {
      await tx.run(sql`ALTER TABLE sessions ADD COLUMN retry_after_reveal INTEGER NOT NULL DEFAULT 0`);
      await tx.run(backfillRevealedRetries);
    }
    if (!columns.some(column => column.name === "cleared_l1")) {
      await tx.run(sql`ALTER TABLE sessions ADD COLUMN cleared_l1 INTEGER NOT NULL DEFAULT 0`);
    }
  });
}

export async function createInitializedDb(dbPath?: string): Promise<BaguDbHandle> {
  const handle = createDb(dbPath);
  await ensureSchema(handle.db);
  return handle;
}

let singletonPromise: Promise<BaguDbHandle> | null = null;

export function getDefaultDb(): Promise<BaguDbHandle> {
  if (!singletonPromise) {
    singletonPromise = createInitializedDb();
  }
  return singletonPromise;
}

export function resetDefaultDbForTests(): void {
  if (singletonPromise) {
    void singletonPromise.then((h) => h.close()).catch(() => {});
    singletonPromise = null;
  }
}
