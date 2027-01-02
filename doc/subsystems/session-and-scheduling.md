# Session and Scheduling Subsystem

English | [中文](session-and-scheduling.zh.md)

The **session-and-scheduling** subsystem governs attempt state transitions, optimistic concurrency checkpoints, single-shot completion transactions, `ts-fsrs` spaced-repetition scheduling, SQLite repositories, and full workspace JSON backups ([ADR-0004](../ADR/0004-card-skill-review-item-and-assessment.md), [ADR-0005](../ADR/0005-session-lifecycle-and-recovery.md)).

## 1. Owned Source Scope

- **Core Contracts & Ports**: `src/core/contracts/common.ts`, `src/core/contracts/session.ts`, `src/core/contracts/backup.ts`, `src/core/ports.ts`
- **Domain Engines**: `src/core/session/fsm.ts`, `src/core/session/bagu-prompt.ts`, `src/core/session/coding-question.ts`, `src/core/session/redo.ts`, `src/core/scheduling/policy.ts`, `src/core/scheduling/daily-plan.ts`, `src/core/cram.ts`
- **Application Services**: `src/application/sessions.ts`, `src/application/execution.ts`, `src/application/completion.ts`, `src/application/queries.ts`, `src/application/weakness-enrollment.ts`, `src/application/workspace.ts`, `src/application/container.ts`
- **SQLite & FSRS Adapters**: `src/infrastructure/db/schema.ts`, `src/infrastructure/db/client.ts`, `src/infrastructure/db/repositories/unit-of-work.ts`, `src/infrastructure/db/repositories/takeaway-repository.ts`, `src/infrastructure/db/repositories/backup.ts`, `src/infrastructure/fsrs/ts-fsrs-adapter.ts`
- **BFF Endpoints**: `src/app/api/sessions/route.ts`, `src/app/api/sessions/[id]/discard/route.ts`, `src/app/api/sessions/[id]/scratchpad/route.ts`, `src/app/api/command-center/route.ts`, `src/app/api/history/route.ts`, `src/app/api/history/activity/route.ts`, `src/app/api/takeaways/route.ts`, `src/app/api/export/route.ts`, `src/app/api/import/route.ts`, `src/app/api/evidence/delete/route.ts`, `src/app/api/weaknesses/[id]/route.ts`, `src/app/api/weaknesses/enroll/route.ts`

## 2. Authoritative Contracts

Source: `src/core/contracts/common.ts`

```ts type-equiv
const SessionStageSchema = z.enum([
  "CODING",
  "FOLLOW_UP",
  "PROMPT",
  "DRILL_DOWN",
  "CHECKLIST_DIFF",
  "GUIDED_REVIEW",
  "DEBRIEF",
  "PAUSED",
  "COMPLETED",
]);
type SessionStage = z.infer<typeof SessionStageSchema>;

const FsrsRatingSchema = z.enum(["again", "hard", "good", "easy"]);
type FsrsRating = z.infer<typeof FsrsRatingSchema>;
```

Source: `src/core/session/fsm.ts`

```ts type-equiv
const ALLOWED_TRANSITIONS: Record<SessionStage, readonly SessionStage[]> = {
  CODING: ["CODING", "FOLLOW_UP", "GUIDED_REVIEW", "DEBRIEF", "PAUSED"],
  FOLLOW_UP: ["FOLLOW_UP", "GUIDED_REVIEW", "DEBRIEF", "PAUSED"],
  PROMPT: ["PROMPT", "DRILL_DOWN", "CHECKLIST_DIFF", "GUIDED_REVIEW", "DEBRIEF", "PAUSED"],
  DRILL_DOWN: ["DRILL_DOWN", "CHECKLIST_DIFF", "GUIDED_REVIEW", "DEBRIEF", "PAUSED"],
  CHECKLIST_DIFF: ["CHECKLIST_DIFF", "GUIDED_REVIEW", "DEBRIEF", "PAUSED"],
  GUIDED_REVIEW: ["GUIDED_REVIEW", "CODING", "PROMPT", "DEBRIEF", "COMPLETED", "PAUSED"],
  DEBRIEF: ["DEBRIEF", "GUIDED_REVIEW", "COMPLETED", "PAUSED"],
  PAUSED: [
    "CODING",
    "FOLLOW_UP",
    "PROMPT",
    "DRILL_DOWN",
    "CHECKLIST_DIFF",
    "GUIDED_REVIEW",
    "DEBRIEF",
  ],
  COMPLETED: [],
};
```

Source: `src/core/ports.ts`

```ts type-equiv
interface FsrsPort {
  readonly schedulerVersion: string;
  readonly schedulerConfigJson: string;
  createInitialState(reviewItemId: string, now: Date): FsrsStateRecord;
  schedule(
    current: FsrsStateRecord,
    rating: FsrsRating,
    now: Date,
  ): FsrsScheduleResult;
  previewRatings(
    current: FsrsStateRecord,
    now: Date,
  ): Record<FsrsRating, FsrsScheduleResult>;
}
```

Source: `src/core/contracts/backup.ts`

```ts type-equiv
const BackupSchema = z.strictObject({
  format: z.literal("bagu-workspace"),
  version: z.literal(1),
  exportedAt: z.iso.datetime(),
  settings: AppSettingsRecordSchema,
  skills: z.array(SkillRecordSchema),
  cards: z.array(CardRecordSchema),
  snapshots: z.array(CardSnapshotRecordSchema),
  reviewItems: z.array(ReviewItemSchema),
  fsrsStates: z.array(FsrsStateRecordSchema),
  fsrsReviewLogs: z.array(FsrsReviewLogRecordSchema),
  sessions: z.array(SessionRecordSchema),
  observations: z.array(ObservationRecordSchema),
  messages: z.array(ExaminerMessageRecordSchema),
  assessments: z.array(AssessmentRecordSchema),
  weaknesses: z.array(WeaknessItemRecordSchema),
  takeaways: z.array(PersonalTakeawayRecordSchema).optional(),
  syncMeta: z.array(SyncMetaRecordSchema),
});
type WorkspaceBackup = z.infer<typeof BackupSchema>;
```

## 3. Lifecycle, Scheduling, and Backup Rules

1. **Optimistic Concurrency & Async Freshness**: Every session mutation increments `sessions.version`. Out-of-transaction runner and assistant calls pin `(pending_operation_id, version)` and discard stale replies. `resolveTransitionAfterSubmit` accepts strictness-derived `targetProbes` (`targetProbesForStrictness`) and optional examiner `suggestedAction` for early convergence.
   - During `CODING`, `POST /api/sessions/[id]/answer` with `intent: "question"` uses the checkpointed code. It saves the question and response together under the existing operation and version checks. It clears the sent text and preserves the code, timer, run results, stage and follow-up budget. Omitting the intent still submits an answer. An unsent question carried into `FOLLOW_UP` stays editable and needs an explicit reply to count as an answer.
2. **Idempotent Single-Shot Completion**: `completeSession` runs inside `UnitOfWorkPort.runInTransaction`. `uq_fsrs_review_logs_session_item` guarantees at most one FSRS update per `(session_id, review_item_id)`. When rebuilding a debrief for manual grade edits, `completeSession` reuses `collectUserAnswers` (`src/application/context.ts`) so expression structure feedback stays intact. Learning Mode and solution-exposed attempts guard recall upgrades via `evaluateRatingPolicy` in `src/core/scheduling/policy.ts`. A guided review may finish directly with the same static assessment fallback, transaction and one-write rating guard as a debrief. Finishing a Learning checklist performs the static debrief inside the same transaction and skips scheduling. Paused sessions must resume first. Viewing a Learning solution records exposure and keeps the coding stage. Completed attempts reject new observations. Later lookups from earlier versions cannot alter independent practice or transfer results. Course continuation skips drafts bound to the current plan.
   - Each Practice preview uses the same reference time as the scheduler. After completion, the interval comes from that session’s `reviewedAt` and the due time in `nextStateJson`. The previous interval uses the prior state’s `lastReview` and due time. Missing or malformed timestamps fall back to scheduled days, including `<1d` for zero days. These calculations leave stored records unchanged.
3. **Atomic Full-Workspace Backup**: Export emits `bagu-workspace` v1 JSON including card snapshots; import validates referential integrity, resets active cloud assistant connections to `local_only`, and swaps all tables in one SQLite transaction.
4. **Ungraded Scratchpad Isolation**: `POST /api/sessions/[id]/scratchpad` verifies the session exists and delegates custom Python snippets to the supervised `RunnerPort` without advancing session stages, inserting observations, or mutating FSRS state.
5. **Bagu Practice Single-Focus Opening**: `src/core/session/bagu-prompt.ts` strips the H1 title and `### Key Concepts to Cover` outline from bagu card prompts so `startSession` opens Practice sessions with a single open-ended question (`source: "card_prompt"`), prevents Learning cards without `follow_up_prompts` from leaking outline bullets in the opening transcript (falling back to the extracted question or `NEUTRAL_LEARNING_OPENING`), provides pure helpers (`resolveLearningOutlineVisible`, `resolveBaguPromptDisplay`) for collapsible outline state, and keeps Practice rubrics locked via `canExpandBaguChecklist` until `CHECKLIST_DIFF`, `DEBRIEF`, `GUIDED_REVIEW`, or `COMPLETED`.
6. **Reference Answer Redaction & Redo Eligibility**: `sessionSnapshot` (`src/app/api/_lib/adapters.ts`) strips `reference_answer` in Practice mode until `canRevealReferenceAnswer` passes (same unlock gates as `canRevealSolution` or bagu checklist reveal). `shouldOfferRedoSession` (`src/core/session/redo.ts`) enables linked `parentSessionId` retries after give-up, solution exposure, or `partial`/`fail` rubric verdicts.
7. **Atomic Weakness Enrollment & Progression**: `weakness-enrollment.ts` maps skills to matching 3-minute `syntax_drill` cards when available, idempotently creates or reuses `skill_task` `ReviewItem` rows (promoting `proposed` to `confirmed`), and lets `completeSession` enroll user-checked debrief sub-points while recording `weaknessTransitions` on `DebriefSummary` so `Confirmed → Improving → Resolved` progress persists across reloads. Independent improvement excludes assisted sessions. A full syntax exercise keeps its declared duration in the plan. A scoped check on a larger problem takes up to three minutes. An immediate retry linked to a revealed parent session cannot count as an independent pass or advance a weakness. The transfer query reads only compact criterion rows and the earliest reveal per task, without loading individual drafts or test payloads.
8. **Draft Awareness, Safe Discard & Queue Progression**: `listActiveDrafts()` surfaces every incomplete session (exposed via `GET /api/cards` as `activeDraftsByCardId`). `discardDraft()` (`POST /api/sessions/[id]/discard`) transactionally removes an incomplete session plus its observations and messages while refusing completed sessions or sessions with saved assessments/FSRS logs. Completed `getSessionDetail` responses include `latestReviewLog`, `queueProgress`, and `nextDue` to power Peak-End progression cards.
   - By default, `GET /api/history` returns the 50 most recently started sessions plus all older unfinished drafts, newest first. Each session appears once, with a separate resume link for each draft of the same exercise. An explicit positive `limit` caps the entire session list. Review and Cram Mode share one assessment read. Cram Mode still covers all history.
   - A linked retry records in `retryAfterReveal` whether the original attempt had already revealed the solution. A discarded draft cannot start a new retry. Discarding it after a retry starts preserves the retry’s assistance status and keeps its solution hidden. A later reveal does not affect earlier blind practice.
   - Database upgrades and older backups use `solution_reveal` events at or before the retry started, including events whose contents were cleared. Only when the original session is gone can a local static or manual assessment’s explicit `retry after reveal` tag establish assistance. Without either record, a parent ID alone cannot reconstruct a reveal.
9. **Personal Takeaways, Cram Mode & Backward-Compatible Backups**: One-line pitfall notes are persisted in `personal_takeaways` (`session_id` `ON DELETE SET NULL`, detached on `discardDraft`) via `takeaway-repository.ts` and `/api/takeaways` (`GET`/`POST`/`DELETE`), surviving raw evidence deletion and draft discard. `getHistory()` computes `cram` via `src/core/cram.ts` across all `Again`/`Hard` review logs (`listLogsByRatings`), `partial`/`fail` rubric assessments (resolved against each session's `snapshotDigest`, marking invalidated records `UNVERIFIABLE`), non-deleted `syntax_lookup` observations, and skill-scoped takeaways. `BackupSchema` marks `takeaways` optional so legacy backups without `takeaways` keep exact checksum verification and import cleanly.
   - Cram Mode includes the card domain with personal takeaways and Again / Hard cards so Library can distinguish Python course lessons in `python_basics` from other syntax drills.
10. **Aligned Vim Default**: `AppSettingsRecordSchema`, `createDefaultSettings()`, Drizzle `appSettings`, and SQLite DDL (`client.ts`) all default `vimEnabled` to `false` so first-time users land in Standard keymap unless they explicitly enable Vim.
11. **Interview-Date-Free Daily Plan Scheduling**: `buildDailyPlan()` (`src/core/scheduling/daily-plan.ts`) reserves excluded/deferred due review card IDs so they never reappear in lower-priority pools, checks budget fit across every candidate (falling back to the first oversized item only when nothing fits), and receives `practicedCardIds` (the union of `passedCardIds()`, cards marked `practiced` by `studiedCards()`, and whole-card `reviewedCardIds()`) so graded theory cards are never labeled `"new"` while coding `hotPassed` remains AC-based. Plan launches and next steps opt into `reuseDraft`. The transaction restores the latest draft and its saved snapshot for the same card, mode, review item and parent session. Explicit fresh starts keep existing drafts. When returning to Today, repeated `resume` parameters on `/api/command-center` select still-eligible tasks in their original order, skipping deferred or unavailable items without adding new work. `resumeSession` prefers the bound draft only if the exercise, mode and review target still match. `plan-drafts.ts` keeps that unfinished step through a successful run or a separate rating on the same item. If a second practice draft matches the bound card and review target, `hasSeparateDraft` marks it as available for separate practice. The plan retains its original `draftId`. An ungraded due item remains in the due count. The next review action skips the current item.
12. **Study activity** lists each completed Learning or Practice session by descending `endedAt`, then descending session ID. Retries and repeated attempts keep separate entries. `StudyEntry` uses the frozen card title and type and omits drafts, code, answers and run details. Each session’s `independentPass` uses the evidence rules of `passedCardIds()`. Clearing raw evidence preserves the completion but removes any independent pass that depended on it. Restoring a backup reads activity from the restored sessions and evidence.
   - `getCommandCenter()` returns the last 186 days of completions. `firstActivityAt` and `lastActivityAt` span the full history and are `null` when empty. Each track’s `studied` count includes each active card completed at least once across that history. `GET /api/history/activity` takes UTC ISO timestamps `from` and `to` and returns `{ activity }`. The interval `[from, to)` must be positive and at most 186 × 24 hours. Clients can convert local calendar boundaries to UTC to page through previous dates.

During coding Practice, session creation and detail responses omit the solution, detailed rubric, static hints and future questions until review or reveal. The Python course also hides its syntax reference. Hints requested by the learner still arrive through the examiner. These changes affect the displayed snapshot only. They leave saved code and historical snapshots intact.

Short drill suggestions require a matching `syntax_drill` with a budget of at most three minutes. A targeted review on a multi-skill drill keeps the original task and duration and scores only the selected skill.

For targeted coding checks, the session API defers the success condition until review. A short check on a larger problem shows the original task as context and asks only about the selected step. During independent work the fixture preview keeps hidden case identifiers for grouping results and omits their inputs and expected values. The course sends `reuseDraft: "independent"` to resume the latest unassisted Practice draft in coding or paused from coding with matching assistance level and strictness. Hints, lookups, solution reveals, linked retries and prior L1 use disqualify a draft. Existing `reuseDraft: true` callers retain normal resumption across stages.

Clearing a session or expiring its observations preserves one fact in `clearedL1` when a removed assist change involved L1. The payload becomes `{}`. A backup carries that flag so the attempt still counts as studied but cannot earn an independent pass. Older backups can use surviving assist changes. An already erased change cannot establish earlier L1 use.

## 4. Verified Usage Example

```ts check
import { canTransition, initialStageForCardType, resolveTransitionAfterRun } from "@/core/session";
import { evaluateRatingPolicy } from "@/core/scheduling";

const startStage = initialStageForCardType("ai_coding");
const nextStage = resolveTransitionAfterRun("ai_coding", "AC", startStage);
const allowed = canTransition(nextStage, "DEBRIEF");
const policyCheck = evaluateRatingPolicy({
  mode: "practice",
  targetReviewItemId: "ri_card_attention.self",
  requestedRating: "good",
  solutionExposed: true,
});
void allowed;
void policyCheck.effectiveRating;
```
