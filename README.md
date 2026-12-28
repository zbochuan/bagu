# bagu

English | [中文](README.zh.md)

**bagu** is a local-first workspace for AI engineering interview practice. Implement self-attention in NumPy, run it against mask and shape tests, then explain your choices and schedule a review with FSRS.

**v0.1 alpha** includes 20 cards and 3 reference sheets. You can complete a session without a model or API key. The default application uses built-in questions and a static rubric. Settings saves model provider details, but the examiner and evaluator do not yet use them.

## Quick start

Use macOS or Linux with Node.js 24, pnpm 12, uv and Python 3.12. Run these commands from the repository root.

```bash
pnpm install --frozen-lockfile
uv sync --project runner --python 3.12 --locked
pnpm sync-content
pnpm dev
```

Open [the Command Center](http://127.0.0.1:3000). After editing cards in [content/](content/), run `pnpm sync-content` again or click **Sync Content**. Existing sessions retain their original card snapshot.

> **Run only code you trust.** Submitted Python runs with your local account permissions. The virtual environment isolates dependencies but provides no security sandbox. Keep the service bound to loopback. The bundled cards use Python and NumPy. For optional PyTorch support, run `uv sync --project runner --locked --extra torch`.

## Your first practice session

1. **Choose a card.** Open [Coding Arena](http://127.0.0.1:3000/coding), search for `attention.self`, select **Practice** and click **Start**. Learning Mode lets you consult the solution and skips FSRS grading.
2. **Write and test.** CodeMirror 6 supports Vim and three assistance levels. Click **Run Code** to see each case. Code, draft replies and test results survive a reload after saving.
3. **Explain your approach.** Answer the follow-up after the tests pass. If you get stuck, choose **Give Up / Reveal Solution** to save your attempt and open Guided Review.
4. **Review and schedule.** Choose **Offline / Static Rubric**, grade each criterion and leave anything untested unassessed. Confirm a recall rating to update FSRS, or finish without changing the schedule.

The [Bagu Grilling Arena](http://127.0.0.1:3000/bagu) supports written answers and follow-ups. [Syntax Drills](http://127.0.0.1:3000/drills) cover short Python and NumPy tasks. Use [History](http://127.0.0.1:3000/history) to reopen sessions or delete raw evidence while keeping your review schedule.

## Current scope and roadmap

| Stage | Product scope |
| :--- | :--- |
| v0.1 alpha | 6 AI coding cards, 4 algorithms, 6 theory questions and 4 syntax drills. Includes a daily queue, local testing, draft recovery, manual review and FSRS. |
| v0.2 | Automatic Syntax Drill suggestions, cross-card skill profiles, Mock Interview Mode and daily plans based on time, target role and interview date. |
| v0.3 | AI-assisted Intake with review before publication, skill radar, activity heatmap and workload forecasts. |

Project interviews will need a separate decision on source permissions and evaluation. See [delivery scope and acceptance criteria](doc/ADR/0005-session-lifecycle-and-recovery.md).

## Architecture and decisions

Next.js and TypeScript serve the workspace. Markdown and YAML in `content/` define the cards. Drizzle stores sessions, assessments and review history in SQLite at `data/bagu.db`. Set `BAGU_DB_PATH` to use another database. The default privacy policy is Local Only. Workspace exports can contain code and answers, so keep them private.

| Decision | What it defines |
| :--- | :--- |
| [ADR-0004](doc/ADR/0004-card-skill-review-item-and-assessment.md) | Cards carry exercises, skills connect them and review items own FSRS schedules. |
| [ADR-0005](doc/ADR/0005-session-lifecycle-and-recovery.md) | Training modes, failure paths, resume and one-time completion. |
| [ADR-0006](doc/ADR/0006-runner-trust-boundary-and-data-privacy.md) | Trusted local Python/NumPy/PyTorch execution, tensor checks and opt-in cloud access. A virtual environment only isolates dependencies. |
| [ADR-0007](doc/ADR/0007-rubrics-evidence-and-evaluation.md) | Rubrics, evidence, user corrections and evaluation regression tests. |
| [ADR-0008](doc/ADR/0008-content-revisions-and-index-sync.md) | Stable IDs, revision snapshots, archival and candidate publication. |

See the [full ADR index](doc/ADR/README.md) for the [original product design](doc/ADR/0001-product-shape-and-examiner-centric-workspace.md), [technical baseline](doc/ADR/0002-local-first-dual-store-and-core-architecture.md) and [bilingual documentation contract](doc/ADR/0003-bilingual-documentation-parity-contract.md).

## Development and CI

Run the following checks after setup. Playwright builds the production app with Webpack, starts it on port 3197 and uses an isolated SQLite database. On macOS it uses Google Chrome when available.

```bash
pnpm check:lines
pnpm typecheck
runner/.venv/bin/python -m pytest runner
pnpm test
pnpm eval:check
pnpm exec playwright install chromium
pnpm test:e2e
```

[Application CI](.github/workflows/ci.yml) runs on pushes and pull requests. Each text file may contain up to 500 lines, including blanks and comments. The generated lockfiles `pnpm-lock.yaml` and `runner/uv.lock` are exempt.

## Check the documentation

```bash
# Check all document pairs and section hashes
pnpm run verify-translation-pairing

# After editing both languages, regenerate records and check again
pnpm run verify-translation-pairing --write
pnpm run verify-translation-pairing
```
