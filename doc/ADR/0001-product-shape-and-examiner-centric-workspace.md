# ADR-0001: Product Shape & Examiner-Centric Workspace (Phase 1: AI Technical Interview)

English | [中文](0001-product-shape-and-examiner-centric-workspace.zh.md)

| Field | Value |
| :--- | :--- |
| Status | Partially superseded by ADR-0004–0008 and ADR-0010 |
| Date | 2026-12-28 |
| Scope | Product Shape, UX Loops, Phase 1 Boundary & Phase 2 Extensibility |

> **Current scope** The original product rationale and workspace direction stand. Follow [ADR-0004](0004-card-skill-review-item-and-assessment.md) for review granularity, [ADR-0005](0005-session-lifecycle-and-recovery.md) for modes and release scope, [ADR-0006](0006-runner-trust-boundary-and-data-privacy.md) for data boundaries, [ADR-0007](0007-rubrics-evidence-and-evaluation.md) for assessment, [ADR-0008](0008-content-revisions-and-index-sync.md) for publication and [ADR-0010](0010-desktop-english-first-and-goal-oriented-navigation.md) for supported devices, interface language and navigation. Project interviews need separate review.

## 1. Context

Preparing for modern AI engineering interviews exposes three coupled failures in existing study tools:

- **Syntax Amnesia ("Rusty Hand-Coding")**: Heavy daily reliance on AI coding assistants erodes muscle memory for writing raw Python, standard-library DSA idioms (`heapq`, `collections`, `bisect`), and PyTorch/NumPy tensor operations without autocomplete.
- **Passive Illusion of Competence**: Conventional question banks and "Bagu" sites present static reference answers. Reading an answer creates false confidence that collapses as soon as an interviewer probes two layers deeper.
- **Fragmented Memory Loops**: Algorithm grinding (LeetCode), AI core implementations (Attention, LoRA, RoPE, RMSNorm), CS/AI theory review, and post-mortem error tracking live in separate tools with no shared forgetting curve or longitudinal diagnosis.

Additionally, real coding interviews diverge widely in editor assistance: online assessments (NowCoder, HackerRank) often provide basic Web IDE autocomplete, whereas live coding rounds (CoderPad, shared docs) frequently disable autocomplete or execution altogether.

Instead of building a thin aggregator that scrapes external platforms, `bagu` is positioned as a **self-hosted, all-in-one local center** where all practice, grilling, code execution, and memory scheduling happen natively while composing battle-tested open-source libraries.

## 2. Decision

We lock the following eight product-shape decisions for **Phase 1 (AI Technical Interview)**, while keeping the core abstractions ready for **Phase 2 (Project Deep-Dive Interview)**.

### 2.1 Runtime Shell & Visual Identity

- **Local Web App (`localhost`)**: Runs as a self-hosted web application in the local browser for fast startup, rapid iteration, native CodeMirror integration, and seamless local Python execution.
- **Geek Dark Command Center**: Default visual direction inspired by Linear and Raycast—deep charcoal surfaces, crisp hairline borders, high-signal data visualizations (retention curves, radar charts, heatmaps), and keyboard-first ergonomics.

### 2.2 Four Core Workspaces & Daily Flow

Opening `bagu` lands on a high-craft **Command Center Overview** with one-click top navigation into three specialized arenas:

| Workspace | Primary Role | Core Interaction |
| :--- | :--- | :--- |
| Command Center Overview | Daily mission control | FSRS Due Queue, retention/workload curves, AI domain radar, activity heatmap, and Weakness Profile. |
| Coding Arena | LeetCode & AI hand-coding | Left problem statement + instrumented syntax cheatsheet drawer; right CodeMirror 6 Vim editor + 3-tier Training Wheels + local Python runner + Socratic Examiner sidebar. |
| 3-Minute Syntax Drills | Rapid syntax rehabilitation | Short muscle-memory drills targeting Python/PyTorch idioms and newly detected syntax gaps. |
| AI Bagu Grilling Arena | Deep theory interrogation | Pure-text multi-turn Socratic grilling (2–4 follow-up layers) ending with a ✅ Pass / ⚠️ Partial / ❌ Miss checklist diff. |

### 2.3 Dual-Track Syntax Rehabilitation

Syntax recovery operates through two mutually reinforcing mechanisms:

1. **In-Arena Training Wheels & Telemetry Cheatsheet**: The coding editor exposes hot-swappable assistance tiers (`L1 Rehab` with curated Python/PyTorch API completion, `L2 OA` with keywords + local identifiers only, `L3 Bare` with syntax highlighting only). Opening any item in the side syntax cheatsheet records a `syntax_lookup` telemetry event and surfaces it in the Weakness Profile.
2. **Standalone 3-Minute Syntax Drills**: A dedicated lightweight drill lane trains high-frequency constructs (`heapq`, custom sort keys, slicing, `torch.gather`, `masked_fill`, `einsum`), automatically spawning new micro-drills from syntax weaknesses exposed during coding sessions.

### 2.4 Examiner-Centric Grilling Pacing

The soul of `bagu` is **Examiner-Centric Grilling**, governed by clear pacing rather than an unguided chat box:

- **Coding Arena Pacing**: Quiet during normal coding so flow is never broken; provides progressive, non-spoiling hints on demand (`L1 Intuition -> L2 Key API/Data Structure -> L3 Pseudocode`) using live editor code and tracebacks; **automatically initiates 1–2 targeted follow-up questions upon AC** attacking complexity, edge cases, and AI scale constraints (e.g., 128k context OOM). An optional **Mock Interview Mode** toggle adds a countdown timer and enforces a pre-coding explanation gate.
- **Bagu Grilling Arena Pacing**: Pure-text focused answering (no voice STT in v0.1) to keep review fast and structured. The examiner withholds reference answers, probes fuzzy statements 2–4 layers deep under selectable strictness (`Gentle / Standard / Pressure`), and reveals a structured rubric diff (`✅ Pass / ⚠️ Partial / ❌ Miss`) only after grilling finishes. On subsequent FSRS reviews, the examiner targets previously missed layers directly.

### 2.5 Content Cold-Start & Expansion

- **Plain-Text Local Library**: All cards (LeetCode algorithms, AI core implementations, syntax drills, and AI theory Bagu) live as Git-friendly Markdown + YAML files under `content/`.
- **Curated AI Seed Pack**: Ships with a focused high-signal seed set covering classic algorithmic patterns, AI hand-coding staples (Self-Attention, Multi-Head Attention, RMSNorm, Softmax/Cross-Entropy, LoRA, RoPE), Python/PyTorch syntax drills, and core AI theory topics.
- **AI-Assisted Intake**: Users can paste raw interview reports, problem statements, or notes inside the UI to have AI compile them into structured `content/` cards complete with test harnesses or grilling rubrics.

### 2.6 Human-in-the-Loop FSRS & The Trilogy

Every coding run, exception type, code diff, syntax lookup, hint escalation, and examiner turn is logged into **The Trilogy** (full-journey telemetry). At the end of each session:

1. The AI synthesizer evaluates full session telemetry and proposes an **FSRS rating** (`1 Again / 2 Hard / 3 Good / 4 Easy`) with explicit justification.
2. The user confirms or overrides the rating via keyboard shortcuts (`1/2/3/4`), updating FSRS scheduling (`ts-fsrs`) and refreshing the dynamic **Weakness Profile** in one atomic loop.

### 2.7 Phase 2 Extensibility (Project Deep-Dive Interview)

All scheduling, telemetry, weakness profiling, and grilling flows operate over a generic `Card` abstraction (`leetcode | ai_coding | syntax_drill | bagu`). When Phase 2 introduces project interviews, adding a `project_deep_dive` card type backed by architecture notes and code excerpts plugs directly into the same Socratic Examiner, Weakness Profile, and FSRS engine with zero structural rewrite.

## 3. Consequences

### Positive

- Directly addresses syntax amnesia without turning practice into passive reading or overwhelming users with rigid forced checklists on every problem.
- Gives the AI Examiner true longitudinal memory ("The Trilogy") instead of stateless chat amnesia.
- Delivers a clean v0.1 scope focused on AI technical interviews while protecting Phase 2 project-interview extensibility.

### Trade-offs & Risks

- **No Voice Input in v0.1**: Deferring speech-to-text keeps the Bagu Grilling Arena fast and reliable, though practicing spoken fluency requires a future optional STT module.
- **Curation Effort**: Relying on local Markdown cards instead of live LeetCode scraping avoids brittle session cookies, but requires a smooth AI Intake workflow so adding new problems stays frictionless.
