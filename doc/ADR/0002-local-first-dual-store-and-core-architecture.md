# ADR-0002: Local-First Dual-Store, Execution Harness & Core Architecture

English | [中文](0002-local-first-dual-store-and-core-architecture.zh.md)

| Field | Value |
| :--- | :--- |
| Status | Partially superseded by ADR-0004–0008 |
| Date | 2026-12-28 |
| Scope | Tech Stack, System Topology, Data Model, Editor, Python Runner & AI Pipeline |

> **Current scope** The local web stack, editor and dual-store approach stand. Follow [ADR-0004](0004-card-skill-review-item-and-assessment.md) for modules and data modeling, [ADR-0005](0005-session-lifecycle-and-recovery.md) for session transactions, [ADR-0006](0006-runner-trust-boundary-and-data-privacy.md) for trusted local execution and privacy, [ADR-0007](0007-rubrics-evidence-and-evaluation.md) for assessment and [ADR-0008](0008-content-revisions-and-index-sync.md) for synchronization.

## 1. Context

`bagu` runs locally on an Apple Silicon macOS developer workstation (currently provisioned with Node.js v26, pnpm v12, system Python 3.15, and `uv` 0.13) and must satisfy four competing engineering requirements:

- **Zero-Friction Startup**: A single `pnpm dev` command should launch the entire workspace without orchestrating Docker Compose, external databases, or multi-service CORS setups.
- **Git-Friendly Authoring + Analytical Queries**: Problems, AI Bagu notes, and syntax cheatsheets should be human-editable Markdown/YAML files versioned in Git, whereas telemetry events, FSRS scheduling states, and weakness aggregations require structured relational queries.
- **Real Python/NumPy/PyTorch Execution**: AI hand-coding cards must run genuine Python scientific stacks (`numpy`, optionally `torch`) with millisecond startup and structured traceback capture, without breaking on bleeding-edge system Python 3.15 wheel gaps.
- **Clean Domain Boundaries**: Core logic (`content`, `fsrs`, `telemetry`, `runner`, `ai`) must remain decoupled from UI components so future CLI tools, desktop wrappers, or Phase 2 project-interview cards require no rewrites.

## 2. Decision

### 2.1 Technology Stack

| Layer | Choice | Rationale |
| :--- | :--- | :--- |
| Full-Stack Web App | Next.js (App Router) + TypeScript + Tailwind CSS | Single-process UI + BFF Route Handlers, zero CORS, rapid iteration. |
| Code Editor | CodeMirror 6 + `@replit/codemirror-vim` | Rock-solid Vim keybindings and clean `Compartment` hot-swapping for 3-tier Training Wheels. |
| Local State Store | SQLite (`data/bagu.db`) + Drizzle ORM | Zero-ops local relational storage with type-safe queries and atomic transactions. |
| Spaced Repetition | `open-spaced-repetition/ts-fsrs` | Modern FSRS algorithm with retrievability curves and proven Anki-ecosystem accuracy. |
| Python Execution | `uv`-managed isolated Python 3.12 venv (`runner/`) | Clean wheel support for `numpy`/`torch`, zero global pollution, millisecond subprocess execution. |
| AI Integration | Model-agnostic OpenAI-compatible / Vercel AI SDK | Supports any user-configured API provider or local Ollama, with Zod structured outputs. |

### 2.2 System Topology (Four Decoupled Planes)

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                   Next.js App Router (localhost:3000)                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌─────────────┐  │
│  │ Command Ctr  │  │ Coding Arena │  │ 3m Drills    │  │ Bagu Arena  │  │
│  │ (Overview)   │  │ (CM6 + Vim)  │  │ (Syntax)     │  │ (Grilling)  │  │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └──────┬──────┘  │
│         └─────────────────┴────────┬────────┴─────────────────┘         │
│                                    ▼                                    │
│                     Next.js Route Handlers (BFF API)                    │
├──────────────────┬──────────────────┬──────────────────┬────────────────┤
│  Content Plane   │ Execution Plane  │ Scheduling Plane │   AI Plane     │
│  Markdown/YAML   │ uv + Python 3.12 │    ts-fsrs       │ Context Builder│
│  Parse & Sync    │ JSON Test Harness│  Retention/Load  │ FSM & Debrief  │
└────────┬─────────┴────────┬─────────┴────────┬─────────┴───────┬────────┘
         ▼                  ▼                  ▼                 ▼
   ./content/*.md    ./runner/.venv     ./data/bagu.db      LLM Provider
```

All domain services live inside `src/core/` (`content/`, `fsrs/`, `telemetry/`, `runner/`, `ai/`) and expose pure TypeScript interfaces consumed by Next.js Route Handlers.

### 2.3 Dual-Store Data Model (7 SQLite Tables)

Plain-text files under `content/` are the source of truth for card definitions and are incrementally indexed into SQLite by `content_hash`. Runtime state and longitudinal telemetry live in `data/bagu.db` across seven focused tables:

| Table | Responsibility | Key Fields |
| :--- | :--- | :--- |
| `cards` | Indexed metadata synced from `content/` | `id`, `slug`, `type` (`leetcode \| ai_coding \| syntax_drill \| bagu \| project_deep_dive`), `title`, `domain`, `difficulty`, `tags_json`, `content_path`, `content_hash` |
| `fsrs_states` | Live `ts-fsrs` scheduling state per card | `card_id`, `state`, `due`, `stability`, `difficulty`, `elapsed_days`, `scheduled_days`, `reps`, `lapses`, `last_review` |
| `sessions` | Individual coding or grilling sessions | `id`, `card_id`, `mode`, `strictness`, `assist_level`, `stage`, `started_at`, `ended_at`, `ai_suggested_rating`, `user_final_rating`, `debrief_json` |
| `telemetry_events` | **The Trilogy** time-ordered behavioral trail | `id`, `session_id`, `card_id`, `event_type` (`code_run \| syntax_lookup \| hint_request \| assist_change \| code_snapshot`), `payload_json`, `created_at` |
| `examiner_messages` | Multi-turn Socratic Examiner dialogue | `id`, `session_id`, `stage`, `role`, `content`, `meta_json`, `created_at` |
| `weakness_items` | Dynamically weighted & decaying Weakness Profile | `id`, `category`, `tag_key`, `title`, `evidence_count`, `severity_score`, `last_seen_at`, `status` (`active \| improving \| resolved`) |
| `fsrs_review_logs` | Immutable review history for heatmaps & curves | `id`, `card_id`, `session_id`, `rating`, `state`, `scheduled_days`, `elapsed_days`, `reviewed_at` |

### 2.4 Three Core Subsystems

#### A. CodeMirror 6 + Compartment-Based 3-Tier Training Wheels

Instead of running a heavyweight language server from day one, the editor uses CodeMirror 6 `Compartment` extensions to hot-swap autocomplete behavior without remounting or losing Vim state:

- **`L1 Rehab`**: Python syntax highlighting + auto-closing brackets + curated AI/DSA API completion source (`collections`, `heapq`, `bisect`, `itertools`, `numpy`, `torch.nn.functional`, common tensor methods with signatures and one-line usage notes).
- **`L2 OA`**: Python keywords + in-buffer local identifier completion + auto-closing brackets (standard library and PyTorch API completions disabled).
- **`L3 Bare`**: All `autocompletion` extensions unloaded; pure Vim + syntax highlighting only.

#### B. Isolated Python Execution Harness (`runner/execute.py`)

Next.js Route Handlers invoke `uv run --directory runner python execute.py` as a bounded child process (5s timeout, stdout truncation) against an isolated Python 3.12 virtual environment. The harness executes user code against card-defined test cases and emits strict JSON containing:

- Aggregate verdict (`AC | WA | TLE | RE | SYNTAX_ERROR`) and per-case `passed / input / expected / actual / stdout / runtime_ms`.
- Structured exception metadata (`exception_type`, `line_no`, `message`, `traceback`) written directly into `telemetry_events` so the AI Examiner and Weakness Profile can track recurring failure modes quantitatively.

#### C. AI Examiner Pipeline (Context Assembler + FSM + Structured Debrief)

1. **Context Assembler**: Builds a token-budgeted prompt combining the card statement, hidden examiner rubric, live editor buffer, recent run/error diffs, prior session summaries on the same card, and top-K active `weakness_items` in the card's domain.
2. **State-Machine Streaming Examiner**:
   - Coding FSM: `PRE_BRIEF` (Mock Mode only) -> `CODING` (on-demand L1/L2/L3 hints) -> `FOLLOW_UP` (automatic 1–2 post-AC grilling turns) -> `DEBRIEF`.
   - Bagu FSM: `PROMPT` -> `DRILL_DOWN` (2–4 probing rounds by strictness) -> `CHECKLIST_DIFF` (`✅ / ⚠️ / ❌` rubric comparison) -> `DEBRIEF`.
3. **Structured Debrief Synthesizer**: Uses Zod-validated structured output at session end to emit `suggested_fsrs_rating (1–4)`, justification, rubric coverage, `detected_weaknesses`, and optional candidate Syntax Drills. User confirmation (`1/2/3/4`) commits `fsrs_states`, `fsrs_review_logs`, and `weakness_items` atomically.

### 2.5 Repository Layout

```text
bagu/
├── content/                  # Git-tracked plain-text cards & syntax cheatsheets
│   ├── leetcode/
│   ├── ai-coding/
│   ├── syntax-drills/
│   ├── bagu/
│   └── cheatsheets/
├── runner/                   # uv-managed Python 3.12 execution harness
│   ├── pyproject.toml
│   └── execute.py
├── data/                     # Git-ignored local SQLite runtime database
│   └── bagu.db
├── src/
│   ├── app/                  # Next.js App Router pages & BFF API routes
│   ├── core/                 # Pure domain engines (content/fsrs/telemetry/runner/ai)
│   ├── db/                   # Drizzle ORM schema & connection
│   └── components/           # Dark Command Center UI, CM6+Vim editor, charts
├── scripts/                  # Maintenance & CI verification scripts
└── doc/                      # Bilingual ADRs & i18n rules
```

## 3. Consequences

### Positive

- Single-command startup (`pnpm dev`) with zero external service dependencies, while still supporting genuine `numpy` / `torch` execution on Apple Silicon.
- Clean separation between Git-versioned knowledge (`content/`) and local telemetry (`data/bagu.db`) prevents merge noise while enabling rich analytics.
- Pure domain modules under `src/core/` allow clean unit testing and effortless Phase 2 expansion.

### Trade-offs & Risks

- **Local Execution Trust Boundary**: Running code in a local subprocess rather than a Docker sandbox is fast and ergonomic for single-user self-hosting, but `bagu` must remain bound to `localhost` and never be exposed directly as a multi-tenant public judge without adding container isolation.
- **Native SQLite Driver Compatibility on Node v26**: Drizzle SQLite driver selection (`better-sqlite3` vs `@libsql/client` local file mode) must be smoke-tested during scaffolding to ensure clean installs on Node v26 + Apple Silicon.
