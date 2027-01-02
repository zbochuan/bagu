// @see doc/subsystems/session-and-scheduling.md
import {
  sqliteTable,
  text,
  integer,
  real,
  primaryKey,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core";

export const cards = sqliteTable(
  "cards",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    type: text("type").notNull(), // leetcode | ai_coding | syntax_drill | bagu
    title: text("title").notNull(),
    domain: text("domain").notNull(),
    difficulty: text("difficulty").notNull(), // easy | medium | hard
    tagsJson: text("tags_json").notNull().default("[]"),
    source: text("source").notNull().default("seed"), // seed | manual | generated
    taskKey: text("task_key").notNull(),
    contentPath: text("content_path").notNull(),
    contentRevision: integer("content_revision").notNull(),
    rubricRevision: integer("rubric_revision").notNull(),
    contentHash: text("content_hash").notNull(),
    rubricHash: text("rubric_hash").notNull(),
    fixturesHash: text("fixtures_hash").notNull(),
    activeSnapshotDigest: text("active_snapshot_digest").notNull(),
    timeBudgetMin: integer("time_budget_min").notNull().default(15),
    cheatsheetRefsJson: text("cheatsheet_refs_json").notNull().default("[]"),
    archivedAt: text("archived_at"),
    compatibilityFlag: integer("compatibility_flag", { mode: "boolean" })
      .notNull()
      .default(false),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_cards_type_domain").on(table.type, table.domain),
    index("idx_cards_task_key").on(table.taskKey),
    index("idx_cards_archived_at").on(table.archivedAt),
  ],
);

export const skills = sqliteTable(
  "skills",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    domain: text("domain").notNull(),
    description: text("description").notNull().default(""),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_skills_domain").on(table.domain)],
);

export const cardSkills = sqliteTable(
  "card_skills",
  {
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "restrict" }),
    skillId: text("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "restrict" }),
  },
  (table) => [
    primaryKey({ columns: [table.cardId, table.skillId] }),
    index("idx_card_skills_skill_id").on(table.skillId),
  ],
);

export const cardSnapshots = sqliteTable(
  "card_snapshots",
  {
    digest: text("digest").primaryKey(),
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "restrict" }),
    contentRevision: integer("content_revision").notNull(),
    rubricRevision: integer("rubric_revision").notNull(),
    contentHash: text("content_hash").notNull(),
    rubricHash: text("rubric_hash").notNull(),
    fixturesHash: text("fixtures_hash").notNull(),
    payloadJson: text("payload_json").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("idx_card_snapshots_card_rev").on(
      table.cardId,
      table.contentRevision,
      table.rubricRevision,
    ),
  ],
);

export const reviewItems = sqliteTable(
  "review_items",
  {
    id: text("id").primaryKey(),
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "restrict" }),
    skillId: text("skill_id").references(() => skills.id, {
      onDelete: "restrict",
    }),
    taskKey: text("task_key").notNull(),
    targetType: text("target_type").notNull(), // card | skill_task
    prompt: text("prompt").notNull(),
    successCondition: text("success_condition").notNull(),
    compatibleSnapshotDigest: text("compatible_snapshot_digest"),
    status: text("status").notNull().default("active"), // active | suspended | retired
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_review_items_card_id").on(table.cardId),
    index("idx_review_items_task_key_status").on(table.taskKey, table.status),
    index("idx_review_items_skill_id").on(table.skillId),
  ],
);

export const fsrsStates = sqliteTable(
  "fsrs_states",
  {
    reviewItemId: text("review_item_id")
      .primaryKey()
      .references(() => reviewItems.id, { onDelete: "restrict" }),
    state: text("state").notNull(), // new | learning | review | relearning
    due: text("due").notNull(),
    stability: real("stability").notNull().default(0),
    difficulty: real("difficulty").notNull().default(0),
    elapsedDays: real("elapsed_days").notNull().default(0),
    scheduledDays: real("scheduled_days").notNull().default(0),
    learningSteps: integer("learning_steps").notNull().default(0),
    reps: integer("reps").notNull().default(0),
    lapses: integer("lapses").notNull().default(0),
    lastReview: text("last_review"),
    schedulerVersion: text("scheduler_version").notNull(),
    schedulerConfigJson: text("scheduler_config_json").notNull().default("{}"),
    version: integer("version").notNull().default(1),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("idx_fsrs_states_due").on(table.due)],
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "restrict" }),
    snapshotDigest: text("snapshot_digest")
      .notNull()
      .references(() => cardSnapshots.digest, { onDelete: "restrict" }),
    reviewItemId: text("review_item_id").references(() => reviewItems.id, {
      onDelete: "restrict",
    }),
    parentSessionId: text("parent_session_id"),
    retryAfterReveal: integer("retry_after_reveal", { mode: "boolean" }).notNull().default(false),
    clearedL1: integer("cleared_l1", { mode: "boolean" }).notNull().default(false),
    mode: text("mode").notNull(), // learning | practice
    strictness: text("strictness").notNull(), // gentle | standard | pressure
    assistLevel: text("assist_level").notNull(), // L1 | L2 | L3
    stage: text("stage").notNull(), // CODING | FOLLOW_UP | PROMPT | DRILL_DOWN | CHECKLIST_DIFF | GUIDED_REVIEW | DEBRIEF | PAUSED | COMPLETED
    pausedFromStage: text("paused_from_stage"),
    endReason: text("end_reason"), // ac | submitted | gave_up | skipped | timeout | aborted
    version: integer("version").notNull().default(1),
    draftCode: text("draft_code").notNull().default(""),
    draftAnswer: text("draft_answer").notNull().default(""),
    solutionExposed: integer("solution_exposed", { mode: "boolean" })
      .notNull()
      .default(false),
    pendingOperationId: text("pending_operation_id"),
    elapsedSeconds: integer("elapsed_seconds").notNull().default(0),
    aiSuggestedRating: text("ai_suggested_rating"), // again | hard | good | easy
    userFinalRating: text("user_final_rating"), // again | hard | good | easy
    debriefSummaryJson: text("debrief_summary_json"),
    startedAt: text("started_at").notNull(),
    endedAt: text("ended_at"),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_sessions_card_id").on(table.cardId),
    index("idx_sessions_stage").on(table.stage),
    index("idx_sessions_started_at").on(table.startedAt),
  ],
);

export const fsrsReviewLogs = sqliteTable(
  "fsrs_review_logs",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "restrict" }),
    reviewItemId: text("review_item_id")
      .notNull()
      .references(() => reviewItems.id, { onDelete: "restrict" }),
    rating: text("rating").notNull(), // again | hard | good | easy
    reviewedAt: text("reviewed_at").notNull(),
    priorStateJson: text("prior_state_json").notNull(),
    nextStateJson: text("next_state_json").notNull(),
    scheduledDays: real("scheduled_days").notNull(),
    elapsedDays: real("elapsed_days").notNull(),
    schedulerVersion: text("scheduler_version").notNull(),
    schedulerConfigJson: text("scheduler_config_json").notNull().default("{}"),
  },
  (table) => [
    uniqueIndex("uq_fsrs_review_logs_session_item").on(
      table.sessionId,
      table.reviewItemId,
    ),
    index("idx_fsrs_review_logs_item").on(table.reviewItemId),
    index("idx_fsrs_review_logs_reviewed_at").on(table.reviewedAt),
  ],
);

export const observations = sqliteTable(
  "observations",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "restrict" }),
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "restrict" }),
    eventType: text("event_type").notNull(), // code_run | syntax_lookup | hint_request | assist_change | solution_reveal | code_snapshot | answer_submit
    payloadJson: text("payload_json").notNull().default("{}"),
    createdAt: text("created_at").notNull(),
    deletedAt: text("deleted_at"),
  },
  (table) => [
    index("idx_observations_session_created").on(
      table.sessionId,
      table.createdAt,
    ),
    index("idx_observations_card_type").on(table.cardId, table.eventType),
  ],
);

export const examinerMessages = sqliteTable(
  "examiner_messages",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "restrict" }),
    stage: text("stage").notNull(),
    role: text("role").notNull(), // system | examiner | user
    content: text("content").notNull(),
    hintTier: text("hint_tier"), // intuition | key_api | pseudocode
    metaJson: text("meta_json").notNull().default("{}"),
    createdAt: text("created_at").notNull(),
    deletedAt: text("deleted_at"),
  },
  (table) => [
    index("idx_examiner_messages_session_created").on(
      table.sessionId,
      table.createdAt,
    ),
  ],
);

export const assessments = sqliteTable(
  "assessments",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "restrict" }),
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "restrict" }),
    rubricRevision: integer("rubric_revision").notNull(),
    criterionId: text("criterion_id").notNull(),
    skillId: text("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "restrict" }),
    verdict: text("verdict").notNull(), // pass | partial | fail | unassessed
    evidenceIdsJson: text("evidence_ids_json").notNull().default("[]"),
    assistanceUsedJson: text("assistance_used_json").notNull().default("[]"),
    confidence: real("confidence"),
    rationale: text("rationale").notNull().default(""),
    evaluatorType: text("evaluator_type").notNull(), // llm | manual | static
    evaluatorModel: text("evaluator_model"),
    promptVersion: text("prompt_version"),
    required: integer("required", { mode: "boolean" }).notNull().default(true),
    evidenceInvalidated: integer("evidence_invalidated", { mode: "boolean" })
      .notNull()
      .default(false),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("idx_assessments_session_id").on(table.sessionId),
    index("idx_assessments_skill_id").on(table.skillId),
    index("idx_assessments_card_criterion").on(table.cardId, table.criterionId),
  ],
);

export const weaknessItems = sqliteTable(
  "weakness_items",
  {
    id: text("id").primaryKey(),
    skillId: text("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "restrict" }),
    taskKey: text("task_key"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: text("status").notNull().default("proposed"), // proposed | confirmed | improving | resolved | dismissed
    evidenceCount: integer("evidence_count").notNull().default(0),
    distinctAttemptCount: integer("distinct_attempt_count").notNull().default(0),
    severityScore: real("severity_score").notNull().default(0),
    latestSessionId: text("latest_session_id").references(() => sessions.id, {
      onDelete: "restrict",
    }),
    supportingAssessmentIdsJson: text("supporting_assessment_ids_json")
      .notNull()
      .default("[]"),
    proposedReviewItemId: text("proposed_review_item_id").references(
      () => reviewItems.id,
      { onDelete: "restrict" },
    ),
    firstSeenAt: text("first_seen_at").notNull(),
    lastSeenAt: text("last_seen_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("uq_weakness_items_skill_id").on(table.skillId),
    index("idx_weakness_items_status").on(table.status),
  ],
);

export const appSettings = sqliteTable("app_settings", {
  id: text("id").primaryKey(), // singleton row 'default'
  privacyPolicy: text("privacy_policy").notNull().default("local_only"),
  defaultMode: text("default_mode").notNull().default("practice"),
  defaultStrictness: text("default_strictness").notNull().default("standard"),
  defaultAssistLevel: text("default_assist_level").notNull().default("L2"),
  retentionDays: integer("retention_days").notNull().default(180),
  activeProviderId: text("active_provider_id"),
  providersJson: text("providers_json").notNull().default("[]"),
  vimEnabled: integer("vim_enabled", { mode: "boolean" }).notNull().default(false),
  updatedAt: text("updated_at").notNull(),
});

export const personalTakeaways = sqliteTable(
  "personal_takeaways",
  {
    id: text("id").primaryKey(),
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "restrict" }),
    skillId: text("skill_id").references(() => skills.id, {
      onDelete: "restrict",
    }),
    sessionId: text("session_id").references(() => sessions.id, {
      onDelete: "set null",
    }),
    note: text("note").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_personal_takeaways_card_id").on(table.cardId),
    index("idx_personal_takeaways_skill_id").on(table.skillId),
    index("idx_personal_takeaways_session_id").on(table.sessionId),
  ],
);

export const syncMeta = sqliteTable("sync_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const schema = {
  cards,
  skills,
  cardSkills,
  cardSnapshots,
  reviewItems,
  fsrsStates,
  fsrsReviewLogs,
  sessions,
  observations,
  examinerMessages,
  assessments,
  weaknessItems,
  personalTakeaways,
  appSettings,
  syncMeta,
};

export type BaguSchema = typeof schema;
