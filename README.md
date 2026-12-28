# bagu

English | [中文](README.zh.md)

**bagu** is a self-hosted, local-first workspace for AI engineering interviews. It helps you write code without assistance, explain it under questioning and revisit specific gaps on a different problem.

> **Design stage.** The repository contains product and architecture decisions and a working documentation check. The application, seed cards and Python runner are planned. There is no `pnpm dev` entry yet.

## A Self-Attention practice session

1. **Start from the Command Center.** Resume a draft, open a due review or pick a starter exercise. Choose Learning for guided work or Practice for an independent attempt.
2. **Write and test.** The Coding Arena pairs CodeMirror 6 and Vim with three editor settings (L1 Rehab, L2 OA, L3 Bare). Ask the examiner for intuition, a key API or pseudocode separately.
3. **Explain or recover.** After tests pass, the examiner might ask why scores are scaled. If a padding mask fails to broadcast, you can end the attempt and use Guided Review to find the first incorrect dimension. A timeout also leads to debriefing.
4. **Check the evidence.** View the answer or test behind each judgment. Untested criteria stay unassessed. Rate recall only for the attempted review item. A separate mask exercise can wait for another day.
5. **Try a variation.** On a later attempt, handle a different mask shape without hints. Track the share of previously failed skills passed on independent variants alongside the share actually retested.

The text-based Bagu Grilling Arena uses the same evidence and review rules. It can probe an unclear explanation over 2–4 rounds before showing the checklist. Short Syntax Drills target individual Python or PyTorch operations.

## Planned releases

| Stage | Product scope |
| :--- | :--- |
| v0.1 | Daily queue, local editor and tests, coding and theory interviews, manual fallback, session recovery and FSRS. Target 20 curated cards across AI coding (6), algorithms (4), theory (6) and syntax (4). |
| v0.2 | Automatic Syntax Drill suggestions, cross-card skill profiles, Mock Interview Mode and daily plans based on time, target role and interview date. |
| v0.3 | AI-assisted Intake with review before publication, skill radar, activity heatmap and workload forecasts. |

Project interviews will need a separate decision on source permissions and evaluation. See [delivery scope and acceptance criteria](doc/ADR/0005-session-lifecycle-and-recovery.md).

## Architecture and decisions

The design keeps a modular Next.js and TypeScript application. Markdown/YAML owns published content. SQLite and Drizzle store local attempts and review history. The application controls transitions and writes. Models suggest questions and assessments. Local Only is the default. Manual debriefing remains available without a model.

| Decision | What it defines |
| :--- | :--- |
| [ADR-0004](doc/ADR/0004-card-skill-review-item-and-assessment.md) | Cards carry exercises, skills connect them and review items own FSRS schedules. |
| [ADR-0005](doc/ADR/0005-session-lifecycle-and-recovery.md) | Training modes, failure paths, resume and one-time completion. |
| [ADR-0006](doc/ADR/0006-runner-trust-boundary-and-data-privacy.md) | Trusted local Python/NumPy/PyTorch execution, tensor checks and opt-in cloud access. A virtual environment only isolates dependencies. |
| [ADR-0007](doc/ADR/0007-rubrics-evidence-and-evaluation.md) | Rubrics, evidence, user corrections and evaluation regression tests. |
| [ADR-0008](doc/ADR/0008-content-revisions-and-index-sync.md) | Stable IDs, revision snapshots, archival and candidate publication. |

See the [full ADR index](doc/ADR/README.md) for the [original product design](doc/ADR/0001-product-shape-and-examiner-centric-workspace.md), [technical baseline](doc/ADR/0002-local-first-dual-store-and-core-architecture.md) and [bilingual documentation contract](doc/ADR/0003-bilingual-documentation-parity-contract.md).

## Check the documentation

```bash
# Check all document pairs and section hashes
pnpm run verify-translation-pairing

# After editing both languages, regenerate records and check again
pnpm run verify-translation-pairing --write
pnpm run verify-translation-pairing
```
