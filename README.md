# bagu

English | [中文](README.zh.md)

**bagu** is a local-first workspace for AI engineering interview practice. Implement self-attention in NumPy, run it against mask and shape tests, then explain your choices and schedule a review with FSRS.

**v0.1 alpha** includes 129 cards and 4 reference sheets. You can complete a session without a model or API key. The default application uses built-in questions and a static rubric. The [Algorithms tab](http://127.0.0.1:3000/library?tab=algorithms) contains the [LeetCode Hot 100](https://leetcode.cn/studyplan/top-100-liked/). Search by number or English or Chinese title, filter by topic and difficulty, and track local practice passes.

## Quick start

Use macOS or Linux with Node.js 24, pnpm 12, uv and Python 3.12. Run these commands from the repository root.

```bash
pnpm install --frozen-lockfile
uv sync --project runner --python 3.12 --locked
pnpm sync-content
pnpm dev
```

Open [Today](http://127.0.0.1:3000). After editing cards in [content/](content/), run `pnpm sync-content` again or select **Sync** in **Library**. Existing sessions retain their original card snapshot.

> **Run only code you trust.** Submitted Python runs with your local account permissions. The virtual environment isolates dependencies but provides no security sandbox. Keep the service bound to loopback. The bundled cards use Python and NumPy. For optional PyTorch support, run `uv sync --project runner --locked --extra torch`.

## Your first practice session

1. **Choose a card.** Open [Coding Arena](http://127.0.0.1:3000/coding), select **AI coding** and search for `attention.self`, select **Practice** and click **Start**. Learning Mode lets you consult the solution and skips FSRS grading.
2. **Write and test.** CodeMirror 6 supports Vim and three assistance levels. Click **Run Code** to see each case. Code, draft replies and test results survive a reload after saving.
3. **Explain your approach.** Answer the follow-up after the tests pass. If you get stuck, choose **Give Up / Reveal Solution** to save your attempt and open Guided Review.
4. **Review and schedule.** Choose **Offline / Static Rubric**, grade each criterion and leave anything untested unassessed. Confirm a recall rating to update FSRS, or finish without changing the schedule.

The [Bagu Grilling Arena](http://127.0.0.1:3000/bagu) supports written answers and follow-ups. [Syntax Drills](http://127.0.0.1:3000/drills) cover short Python and NumPy tasks. Use [History](http://127.0.0.1:3000/history) to reopen sessions or delete raw evidence while keeping your review schedule.

New cards enter the review queue after their first rating. Each algorithm exercise has local examples, a Python solution and a link to the original problem. The examples are independent practice checks. Some tasks use adapters for nodes, in-place mutation or a sequence of operations.

## Assistant and backups

[Settings](http://127.0.0.1:3000/settings) defaults to **Offline**. Under **Interview assistant**, choose **ChatGPT subscription** with a current [Codex CLI](https://developers.openai.com/codex/auth/) or **Claude subscription** with [Claude Code](https://code.claude.com/docs/en/setup). Install the tool on the machine running Bagu. If needed, set its path with `BAGU_CODEX_BIN` or `BAGU_CLAUDE_BIN` and restart. Bagu detects existing logins. Otherwise click **Sign in**, follow the tool’s browser link on the same machine, choose what to share and click **Save Settings**. The official tool manages credentials. Plan access and limits apply. Choosing Offline stops sharing without signing out of the tool.

Hints and follow-ups appear as text arrives. **Cancel** keeps the saved draft. **Retry** starts a new attempt. Grading displays progress and checks the full response and evidence before showing results. The first sharing option sends the current problem, rubric, code, answer, verdict and evidence IDs. The second also allows conversation and assistance history for this session. Manual grading stays local.

**Export all records** downloads an unencrypted JSON file containing all saved sessions, drafts, test runs, messages, assessments, review logs and schedules, weaknesses, settings and card snapshots. Keep your Markdown sources and cheatsheets separately. Close other practice tabs and use **Import JSON** to preview a trusted backup. It may contain runnable Python. Choose **Download current backup** and check that the file was saved. If the download was blocked or canceled, retry or cancel the restore. Once you have the copy, check the confirmation box and choose **Replace workspace**. This replaces local records and settings and switches the assistant offline. Earlier partial exports lack the snapshots required for recovery.

## Current scope and roadmap

| Stage | Product scope |
| :--- | :--- |
| v0.1 alpha | 6 AI coding cards, 100 algorithms, 6 theory questions, 5 rapid syntax drills, and a 12-lesson 2-hour Python syntax course. Includes a daily queue, local testing, draft recovery, manual review and FSRS. |
| v0.1.x | Four-item navigation (Today, Library, Review and Settings), a daily plan sized to the minutes available without an interview date, and interface baseline fixes. See [ADR-0010](doc/ADR/0010-desktop-english-first-and-goal-oriented-navigation.md). |
| v0.2 | Automatic Syntax Drill suggestions, cross-card skill profiles and Mock Interview Mode. |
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
| [ADR-0009](doc/ADR/0009-bidirectional-doc-code-sync-and-ci-gates.md) | Bidirectional code-documentation coupling, contract equivalence and parallel CI gates. |

See the [system architecture catalog](doc/architecture.md), [subsystem reference pages](doc/subsystems/README.md), and the [full ADR index](doc/ADR/README.md) for the [original product design](doc/ADR/0001-product-shape-and-examiner-centric-workspace.md), [technical baseline](doc/ADR/0002-local-first-dual-store-and-core-architecture.md) and [bilingual documentation contract](doc/ADR/0003-bilingual-documentation-parity-contract.md).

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

[Application CI](.github/workflows/ci.yml) and [Doc-Code Bidirectional Sync CI](.github/workflows/doc-code-sync.yml) run on pushes and pull requests. Each text file may contain up to 500 lines, including blanks and comments. The generated lockfiles `pnpm-lock.yaml` and `runner/uv.lock` are exempt.

## Check documentation and code sync

```bash
# Run all 7 bidirectional doc-code and bilingual gates in parallel
pnpm run doc:sync

# After updating paired code and EN/ZH docs, re-stamp records and verify
pnpm run doc:sync:stamp
pnpm run doc:sync
```
