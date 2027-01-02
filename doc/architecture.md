# System Architecture Reference

English | [中文](architecture.zh.md)

This document is the authoritative current-state map of `bagu`. Historical design rationale stays in [Architecture Decision Records](ADR/README.md), while detailed per-subsystem contracts live in the [subsystem reference pages](subsystems/README.md). Mechanical CI gates in `scripts/run-doc-gates.mjs` enforce a 1:1 bijection between every table below and the live repository.

## 1. Layered Topology and Subsystem Ownership

`bagu` runs as a local-first modular monolith bound to `127.0.0.1`:

- **Presentation & BFF (`src/app/`, `src/components/`)**: Next.js App Router pages, CodeMirror 6 + Vim arenas, and same-origin Route Handlers guarded by loopback `Host`/`Origin` and CSRF validation. See [web-arenas](subsystems/web-arenas.md).
- **Application Use Cases (`src/application/`)**: Transaction boundaries, optimistic session version checks, assistant streaming claims, and workspace backup orchestration. See [session-and-scheduling](subsystems/session-and-scheduling.md) and [examiner-and-assistant](subsystems/examiner-and-assistant.md).
- **Domain Core (`src/core/`)**: Pure TypeScript contracts, session FSM rules, rubric validation, FSRS policy, content diff planning, and outbound privacy redaction.
- **Infrastructure & Python Harness (`src/infrastructure/`, `runner/`)**: Drizzle/libSQL persistence (`src/infrastructure/db/schema.ts`), `ts-fsrs` adapter, Codex/Claude CLI and HTTP model clients, and the supervised Python 3.12 test runner (`runner/execute.py`). See [content-and-cards](subsystems/content-and-cards.md) and [runner-and-privacy](subsystems/runner-and-privacy.md).
- **Quality & Doc-Sync Gates (`scripts/`, `.github/workflows/`)**: Parallel static, bilingual, contract-equivalence, catalog-bijection, and co-change CI gates. See [ci-and-governance](subsystems/ci-and-governance.md).

## 2. UI Pages Catalog

Every Next.js page under `src/app/` is mapped 1:1 below and verified by `scripts/verify-doc-catalog.mjs`.

<!-- catalog:ui-pages -->
| Route | Source File | Responsibility |
| :--- | :--- | :--- |
| `/` | `src/app/page.tsx` | Command Center overview, due queue, active session resume, and transfer metrics |
| `/bagu` | `src/app/bagu/page.tsx` | Redirects to `/library?tab=theory` |
| `/bagu/[sessionId]` | `src/app/bagu/[sessionId]/page.tsx` | Multi-turn theory probing, checklist diff, and debrief workspace |
| `/coding` | `src/app/coding/page.tsx` | Redirects to `/library?tab=ai-coding` |
| `/coding/[sessionId]` | `src/app/coding/[sessionId]/page.tsx` | CodeMirror 6 + Vim editor, Python runner results, hints, and debrief |
| `/drills` | `src/app/drills/page.tsx` | Redirects to `/library?tab=drills` |
| `/drills/[sessionId]` | `src/app/drills/[sessionId]/page.tsx` | Fast syntax drill workspace without mandatory post-AC follow-up |
| `/history` | `src/app/history/page.tsx` | Redirects to `/review` |
| `/library` | `src/app/library/page.tsx` | Unified Library picker with tabs for AI Coding, Algorithms (Hot 100), Theory, and Syntax Drills |
| `/review` | `src/app/review/page.tsx` | Session history, Weakness Profile, Cram Mode sprint sheet, and FSRS review timeline |
| `/settings` | `src/app/settings/page.tsx` | Privacy policy, ChatGPT/Claude subscription login, and full JSON backup/restore |

## 3. BFF HTTP API Catalog

Every Route Handler under `src/app/api/` and its exported HTTP methods must match this table 1:1. Mutating `POST` routes require same-origin headers and `x-bagu-csrf`.

<!-- catalog:api-routes -->
| Endpoint | Methods | Purpose |
| :--- | :--- | :--- |
| `/api/cards` | `GET` | List indexed cards with per-card mastery states filtered by type, domain, skill, archive state, or search query |
| `/api/cards/intake` | `GET, POST` | Check AI extraction availability, extract candidate bagu cards from notes, or save validated Markdown cards under `content/bagu/` |
| `/api/chatgpt` | `GET, POST` | Inspect or initiate local Codex CLI login state for ChatGPT subscription assistant |
| `/api/cheatsheets` | `GET` | List reference cheatsheets synced from `content/cheatsheets/` |
| `/api/claude` | `GET, POST` | Inspect or initiate local Claude Code login state for Claude subscription assistant |
| `/api/command-center` | `GET` | Aggregate active session, due FSRS queue, weaknesses, and completion statistics |
| `/api/csrf` | `GET` | Issue or refresh the `bagu_sid` cookie and signed `x-bagu-csrf` token |
| `/api/evidence/delete` | `POST` | Soft-delete raw session observations and messages while keeping FSRS schedules |
| `/api/export` | `GET` | Download a complete `bagu-workspace` v1 JSON backup |
| `/api/history` | `GET` | Fetch past sessions, assessments, FSRS logs, and transfer metrics |
| `/api/history/activity` | `GET` | List completed lessons and exercises for a date range of up to 186 days |
| `/api/import` | `POST` | Preview or atomically restore a validated `bagu-workspace` JSON backup |
| `/api/sessions` | `POST` | Start a new practice or learning session pinned to the active card snapshot |
| `/api/sessions/[id]` | `GET` | Load full session state, snapshot, messages, observations, and FSRS preview |
| `/api/sessions/[id]/answer` | `POST` | Submit a theory response or follow-up explanation and stream examiner reply |
| `/api/sessions/[id]/checkpoint` | `POST` | Persist debounced code/answer drafts, assist level, and elapsed seconds |
| `/api/sessions/[id]/complete` | `POST` | Commit single-shot session completion, manual verdicts, and confirmed FSRS rating |
| `/api/sessions/[id]/discard` | `POST` | Discard an incomplete session draft and its observations/messages without touching FSRS history |
| `/api/sessions/[id]/evaluate` | `POST` | Run rubric evaluation (assistant or offline static fallback) with evidence checks |
| `/api/sessions/[id]/give-up` | `POST` | Freeze the attempt, expose solution access, and enter Guided Review or Debrief |
| `/api/sessions/[id]/hint` | `POST` | Request an Intuition, Key API, or Pseudocode hint and record observation |
| `/api/sessions/[id]/observe` | `POST` | Record client-side observations such as cheatsheet lookups or assist changes |
| `/api/sessions/[id]/pause` | `POST` | Transition an active session to `PAUSED` while saving `paused_from_stage` |
| `/api/sessions/[id]/resume` | `POST` | Resume a `PAUSED` session to its prior stage |
| `/api/sessions/[id]/run` | `POST` | Execute Python code in the supervised runner against card fixtures |
| `/api/sessions/[id]/scratchpad` | `POST` | Run an ungraded custom Python snippet in the supervised runner for stdout/shape inspection |
| `/api/settings` | `GET, POST` | Read or update workspace privacy policy, editor defaults, and provider settings |
| `/api/settings/test` | `POST` | Test reachability, authentication status, and latency for a configured provider |
| `/api/sync` | `POST` | Scan `content/` and apply atomic card/revision/skill synchronization |
| `/api/takeaways` | `DELETE, GET, POST` | List, save, or delete one-line personal takeaway notes linked to cards and skills |
| `/api/weaknesses/[id]` | `POST` | Confirm, dismiss, or update a tracked weakness item |
| `/api/weaknesses/enroll` | `POST` | Enroll an examiner-proposed skill directly into the targeted review queue |

## 4. SQLite Persistence Schema Catalog

`src/infrastructure/db/schema.ts` defines 15 SQLite tables. Adding, removing, or renaming any table or column without updating this catalog fails `pnpm run verify-doc-catalog`.

<!-- catalog:sqlite-tables -->
| Table | Columns | Role |
| :--- | :--- | :--- |
| `cards` | `id, slug, type, title, domain, difficulty, tags_json, source, task_key, content_path, content_revision, rubric_revision, content_hash, rubric_hash, fixtures_hash, active_snapshot_digest, time_budget_min, cheatsheet_refs_json, archived_at, compatibility_flag, updated_at` | Active index of authored cards and current snapshot pointers |
| `skills` | `id, name, domain, description, created_at` | Shared skill dictionary linked across cards and assessments |
| `card_skills` | `card_id, skill_id` | Many-to-many join between cards and exercised skills |
| `card_snapshots` | `digest, card_id, content_revision, rubric_revision, content_hash, rubric_hash, fixtures_hash, payload_json, created_at` | Immutable content, fixture, and rubric snapshots pinned by sessions |
| `review_items` | `id, card_id, skill_id, task_key, target_type, prompt, success_condition, compatible_snapshot_digest, status, version, created_at, updated_at` | Schedulable whole-card or targeted skill recall tasks |
| `fsrs_states` | `review_item_id, state, due, stability, difficulty, elapsed_days, scheduled_days, learning_steps, reps, lapses, last_review, scheduler_version, scheduler_config_json, version, updated_at` | Live FSRS memory state per review item |
| `sessions` | `id, card_id, snapshot_digest, review_item_id, parent_session_id, retry_after_reveal, cleared_l1, mode, strictness, assist_level, stage, paused_from_stage, end_reason, version, draft_code, draft_answer, solution_exposed, pending_operation_id, elapsed_seconds, ai_suggested_rating, user_final_rating, debrief_summary_json, started_at, ended_at, updated_at` | Attempt lifecycle state, drafts, concurrency version, and debrief |
| `fsrs_review_logs` | `id, session_id, review_item_id, rating, reviewed_at, prior_state_json, next_state_json, scheduled_days, elapsed_days, scheduler_version, scheduler_config_json` | Append-only review log with `(session_id, review_item_id)` uniqueness |
| `observations` | `id, session_id, card_id, event_type, payload_json, created_at, deleted_at` | Time-ordered runs, lookups, hints, snapshots, and soft-delete markers |
| `examiner_messages` | `id, session_id, stage, role, content, hint_tier, meta_json, created_at, deleted_at` | Session dialogue turns and hint messages |
| `assessments` | `id, session_id, card_id, rubric_revision, criterion_id, skill_id, verdict, evidence_ids_json, assistance_used_json, confidence, rationale, evaluator_type, evaluator_model, prompt_version, required, evidence_invalidated, created_at` | Per-criterion rubric judgments citing in-session evidence IDs |
| `weakness_items` | `id, skill_id, task_key, title, description, status, evidence_count, distinct_attempt_count, severity_score, latest_session_id, supporting_assessment_ids_json, proposed_review_item_id, first_seen_at, last_seen_at, updated_at` | Longitudinal skill gap tracker driving targeted practice |
| `personal_takeaways` | `id, card_id, skill_id, session_id, note, created_at, updated_at` | User-authored one-line pitfall notes surfaced in Debrief and Cram Mode |
| `app_settings` | `id, privacy_policy, default_mode, default_strictness, default_assist_level, retention_days, active_provider_id, providers_json, vim_enabled, updated_at` | Singleton workspace preferences and provider configurations |
| `sync_meta` | `key, value, updated_at` | Content synchronization metadata and manifest fingerprints |

## 5. Bundled Content Pack Inventory

`content/` holds the Git-versioned seed library verified by `tests/content/seed-pack.test.ts` and `scripts/verify-doc-catalog.mjs`.

<!-- catalog:content-pack -->
| Directory | Markdown Files | Scope |
| :--- | :--- | :--- |
| `content/ai-coding` | `6` | NumPy/PyTorch tensor implementations (Self-Attention, KV-Cache, RoPE, LayerNorm, Softmax, Cross-Entropy) |
| `content/leetcode` | `100` | Complete LeetCode Hot 100 exercises with local Python examples, adapters, and solutions |
| `content/bagu` | `6` | Deep-dive AI systems theory cards with versioned multi-criterion rubrics |
| `content/syntax-drills` | `17` | Short Python/NumPy fluency drills (5 rapid idioms + 12-lesson 2h Python syntax course) |
| `content/cheatsheets` | `4` | Quick-lookup reference sheets recorded as session observations when opened |

## 6. Repository Scripts Catalog

Every script in `package.json` is listed below and cross-checked against documentation references.

<!-- catalog:npm-scripts -->
| Script | Responsibility |
| :--- | :--- |
| `dev` | Start Next.js development server bound to `127.0.0.1:3000` |
| `build` | Build the production Next.js application |
| `start` | Serve the production build on `127.0.0.1:3000` |
| `lint` | Check JavaScript tools with ESLint and TypeScript and tests with Oxlint |
| `typecheck` | Run TypeScript 7 (`tsc --noEmit`) across the workspace |
| `test` | Run the Vitest unit and integration test suite |
| `test:e2e` | Build with Webpack and execute Playwright end-to-end browser tests |
| `check:lines` | Enforce the 500-line ceiling across all non-lock text files |
| `sync-content` | Scan `content/` and synchronize cards, skills, and snapshots into SQLite |
| `eval:check` | Replay human-labeled evaluation regression fixtures |
| `verify-translation-pairing` | Verify EN/ZH bilingual triplets, structural parity, and section hashes |
| `verify-translation-pairing:write` | Re-stamp `.i18n.yaml` records after updating paired EN/ZH documents |
| `verify-doc-links` | Verify relative Markdown links, inline repo paths, code `doc/` refs, and `@see` tags |
| `verify-doc-catalog` | Verify 1:1 bijection of API routes, UI pages, SQLite schema, scripts, and file ownership |
| `verify-type-equiv` | Verify 1:1 equivalence between `ts type-equiv` doc blocks and TypeScript source |
| `verify-doc-typecheck` | Compile `ts check` Markdown code blocks against `tsconfig.json` |
| `verify-doc-code-coupling` | Enforce bidirectional subsystem code-doc hash and Git diff co-change rules |
| `doc:sync` | Run all 7 documentation-and-code synchronization gates in parallel |
| `doc:sync:stamp` | Re-stamp all `.i18n.yaml` files and `doc/code-doc-sync.yaml` together |
