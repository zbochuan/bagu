# ADR-0009: Bidirectional Code-Documentation Synchronization and CI Gates

English | [中文](0009-bidirectional-doc-code-sync-and-ci-gates.zh.md)

| Field | Value |
| :--- | :--- |
| Status | Accepted |
| Date | 2026-12-28 |
| Scope | Documentation Architecture, Bidirectional Code-Doc Coupling & GitHub Actions CI |

## 1. Context

[ADR-0003](0003-bilingual-documentation-parity-contract.md) prevented English and Chinese documents from drifting apart, yet two deeper failure modes remained open during fast iteration:

1. **Code changes without documentation updates**: New API routes, SQLite columns, contract fields, or subsystem behaviors ship while architecture docs describe an older system.
2. **Documentation changes without code updates**: Specifications, tables, or embedded contracts are edited in Markdown without landing the corresponding code change.

To eliminate both directions of drift deterministically, we selectively adapted the documentation-and-CI engineering practices proven in `deepseek-ai/deepseek-harness` to fit `bagu`'s modular monolith.

## 2. Decision

### 2.1 Single-Home Documentation Tiers

Each engineering fact has one authoritative home:

- **ADRs (`doc/ADR/`)**: Durable decision rationale and trade-offs. Historical records remain intact when later ADRs refine specific surfaces.
- **System Architecture Map ([`doc/architecture.md`](../architecture.md))**: Machine-audited 1:1 catalogs of UI pages, BFF API endpoints and HTTP methods, SQLite tables and columns, content counts, and `package.json` scripts.
- **Subsystem Reference Pages ([`doc/subsystems/`](../subsystems/README.md))**: Per-subsystem behavioral contracts, verbatim `ts type-equiv` declarations, and compilable `ts check` examples mapped 1:1 to `scripts/doc-code-map.json`.

### 2.2 Five Mechanical Bidirectional Gates

`pnpm run doc:sync` (`scripts/run-doc-gates.mjs`) executes all documentation and code synchronization gates in parallel:

| Gate | Code -> Doc Enforcement | Doc -> Code Enforcement |
| :--- | :--- | :--- |
| `verify-type-equiv` | Changing a governed TypeScript schema, type, or port without updating its `ts type-equiv` block fails CI | Editing a `ts type-equiv` block in Markdown without changing the TypeScript declaration fails CI |
| `verify-doc-catalog` | Adding or altering an API route, HTTP method, UI page, SQLite column, script, card count, or unowned source file fails CI | Documenting a nonexistent route, method, page, column, script, or stale glob fails CI |
| `verify-doc-links` | Primary subsystem entrypoints must carry `@see`, and every `doc/` Markdown reference in source must resolve | Every relative Markdown link, `#anchor`, and inline repository path in docs must exist on disk without `#L123` line anchors |
| `verify-doc-typecheck` | Breaking an exported TypeScript signature referenced by a `ts check` example fails compilation | Writing a `ts check` example against an unimplemented API fails `tsc --noEmit` |
| `verify-doc-code-coupling` | Modifying governed subsystem code without updating paired docs and stamping `doc/code-doc-sync.yaml` fails tree and Git-diff checks | Modifying subsystem or architecture docs without paired code changes and stamping `doc/code-doc-sync.yaml` fails tree and Git-diff checks |

### 2.3 CI/CD Pipeline Discipline

We adopt four CI/CD execution practices from `deepseek-ai/deepseek-harness`:

- **Dedicated Fast Gate Workflow (`.github/workflows/doc-code-sync.yml`)**: Runs on every `push` and `pull_request` across the full repository (removing blind `doc/**`-only path filters), failing in seconds on drift or `git diff --check` whitespace errors.
- **Superseded Run Cancellation & Least Privilege**: All workflows declare `permissions: contents: read`, `persist-credentials: false`, and `concurrency` cancellation on superseded branch runs.
- **Single Shared Scheduler**: Local `pnpm run doc:sync` and GitHub Actions invoke the exact same `scripts/run-doc-gates.mjs` graph.
- **Auditable Narrow Exceptions**: Structural, contract, catalog, link, and typecheck gates allow zero bypass. In `--diff` co-change checks, pure internal refactors or typo fixes require an explicit commit trailer `Doc-Sync-Ack: <subsystem-id> -- <reason>` surfaced as a CI notice.

## 3. Consequences

### Positive

- Closes code-to-doc and doc-to-code drift symmetrically across contracts, routes, database schema, scripts, links, and subsystem prose.
- Zero extra npm dependencies: all verifiers run directly on Node.js 24+ and the workspace's native TypeScript 7 compiler.
- Self-tested gates (`tests/ci/doc-code-sync.test.ts`) continuously prove that invalid drift in either direction is rejected.

### Trade-offs & Risks

- **Explicit Stamp Workflow**: Contributors updating paired code and docs must run `pnpm run doc:sync:stamp` before committing so `.i18n.yaml` and `doc/code-doc-sync.yaml` stay current.
- **Commit Discipline for Pure Refactors**: Behavior-preserving code refactors or editorial typo fixes require an explicit `Doc-Sync-Ack` commit trailer when the counterpart needs no edit.
