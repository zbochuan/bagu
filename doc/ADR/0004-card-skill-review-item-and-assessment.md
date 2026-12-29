# ADR-0004: Cards, skills, review items and assessment

English | [中文](0004-card-skill-review-item-and-assessment.zh.md)

| Field | Value |
| :--- | :--- |
| Status | Accepted. Section 3 item 4 partially revised by [ADR-0010](0010-desktop-english-first-and-goal-oriented-navigation.md) |
| Date | 2026-12-28 |
| Revises | [ADR-0001](0001-product-shape-and-examiner-centric-workspace.md) sections 2.2, 2.6–2.7 and [ADR-0002](0002-local-first-dual-store-and-core-architecture.md) sections 2.2–2.3 |

## 1. Context

A candidate writes correct attention scaling but needs help broadcasting a mask. A single grade for the implementation hides which part needs another attempt. Conversely, repeating the whole exercise for every missed detail consumes a short practice session.

## 2. What each identifier means

| Entity | Identity and responsibility |
| :--- | :--- |
| Card | `card_id` identifies a reusable prompt, fixtures and rubric across [revisions](0008-content-revisions-and-index-sync.md). |
| Skill | `skill_id` identifies a specific ability shared across cards. A card can exercise many skills through `card_skills`. |
| Session | `session_id` identifies one attempt with a fixed card revision, mode and optional target review item. |
| Observation | `observation_id` references a run, lookup, hint or message in that session. |
| Assessment | `assessment_id` records a judgment on one criterion and skill, with [supporting observations](0007-rubrics-evidence-and-evaluation.md). A session can yield several. |
| ReviewItem | `review_item_id` identifies one repeatable recall task with a prompt and success condition. It targets a whole card or a specific exercise linked to a skill. |

For example, `attention.self` and `attention.multi_head` both exercise `tensor.mask_broadcast`. A missed mask can lead to a task asking for a mask of shape `(B, 1, 1, K)` from `(B, K)`. Only a later attempt at that task can establish its recall grade. No separate scaling review is required.

## 3. Scheduling and planning

An attempt produces two distinct outcomes. The skill profile summarizes assessments. Scheduling accepts only a user-confirmed recall rating.

```text
CardRevision ─── Session ─── Observation ─── Assessment ─── Skill
                    │                                         │
                    │ 0..1                                    ▼
                ReviewItem                              Skill Profile
                    │
                    ▼
                Confirmed rating → FSRS state and log
```

1. The application selects at most one target review item before an attempt. A session without a target still records evidence. Additional findings may propose future tasks. Reuse an active item with the same task key and compatible revision.
2. The user rates recall for the attempted target using [Anki’s rating conventions](https://docs.ankiweb.net/manual/studying). Use `Again` for failed recall, `Hard` for difficult successful recall, `Good` for normal recall and `Easy` for effortless recall. A revealed solution cannot establish unaided success. Allow skipping a grade when recall was never tested. Keep interview feedback separate.
3. Key `fsrs_states` by `review_item_id` and keep an append-only `fsrs_review_logs` history with session, rating, actual review time, prior state, resulting state and scheduler configuration reference. Pin the [ts-fsrs library and model versions](https://open-spaced-repetition.github.io/ts-fsrs/guide/migration) behind an adapter. Test persistence, replay and migration before upgrades.
4. The Command Center first offers resume, due items and a starter exercise for an empty queue. In v0.2 the Planner fits due work, verified gaps and new tasks into available minutes using target role and interview date when supplied. Show estimated time and allow substitutions. Deferring a task leaves its due date intact.

## 4. Boundaries and trade-offs

Keep a modular monolith. Next.js handlers call `application/` use cases. `core/` owns content, sessions, assessment, skills, scheduling and planning rules. `infrastructure/` implements filesystem, SQLite/Drizzle, Python, LLM and FSRS adapters. The seven tables in ADR-0002 are a starting inventory. The application owns transaction boundaries and the domain can run with fake adapters.

v0.1 uses curated skill IDs and explicit tasks. Cross-card aggregation follows in v0.2. This costs some authoring work but avoids scheduling every tag. Project interviews may reuse sessions and evidence. Their source permissions and evaluation criteria still need a decision.

**Acceptance check.** One attempt can pass scaling and miss broadcasting. Confirming the whole-card grade advances only that item. A proposed mask exercise has no review history until attempted and rated.
