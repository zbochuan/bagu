# Subsystem Reference Index

English | [中文](README.zh.md)

Each page below owns the live contract, `ts type-equiv` declarations, compilable `ts check` examples, and owned source paths for one subsystem in `scripts/doc-code-map.json`. `scripts/verify-doc-catalog.mjs` enforces a 1:1 bijection between this index and all subsystem pages.

## Subsystems

| Subsystem Page | Owned Code Scope | Primary Entrypoints |
| :--- | :--- | :--- |
| [content-and-cards.md](content-and-cards.md) | Markdown/YAML card parsing, snapshot hashing, Hot 100 metadata, and SQLite index sync | `src/core/contracts/card.ts`, `src/core/content/index.ts`, `src/infrastructure/content/sync.ts` |
| [session-and-scheduling.md](session-and-scheduling.md) | Session FSM, optimistic checkpoints, single-shot completion, FSRS scheduling, and JSON backups | `src/core/contracts/common.ts`, `src/core/contracts/session.ts`, `src/core/session/fsm.ts`, `src/core/ports.ts`, `src/infrastructure/db/schema.ts` |
| [runner-and-privacy.md](runner-and-privacy.md) | Supervised Python 3.12 runner, tensor/value comparators, loopback/CSRF guard, and secret redaction | `src/core/contracts/runner.ts`, `src/infrastructure/runner/python-runner.ts`, `src/infrastructure/security/request-guard.ts`, `runner/execute.py` |
| [examiner-and-assistant.md](examiner-and-assistant.md) | Socratic Examiner, rubric Evaluator, static offline fallback, and Codex/Claude CLI subscriptions | `src/core/contracts/llm.ts`, `src/core/subscriptions.ts`, `src/application/examiner.ts`, `src/application/evaluation.ts` |
| [web-arenas.md](web-arenas.md) | Next.js App Router pages, CodeMirror 6 + Vim Training Wheels, CSRF API client, and session hooks | `src/components/lib/api-client.ts`, `src/components/lib/usePracticeSession.ts`, `src/components/editor/CodeEditor.tsx` |
| [ci-and-governance.md](ci-and-governance.md) | Parallel doc-code gate scheduler, bilingual pairing, AST equivalence, catalog bijection, and GitHub Actions | `scripts/run-doc-gates.mjs`, `scripts/verify-doc-code-coupling.mjs`, `scripts/verify-type-equiv.mjs` |

## Synchronization Workflow

- Edit affected source files and their paired `.md` and `.zh.md` subsystem pages in the same change.
- Run `pnpm run doc:sync:stamp` to update `.i18n.yaml` hashes and `doc/code-doc-sync.yaml`, then run `pnpm run doc:sync` to verify all 7 gates.
