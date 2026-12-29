# CI and Documentation Governance Subsystem

English | [中文](ci-and-governance.zh.md)

The **ci-and-governance** subsystem enforces the 500-line file ceiling, bilingual EN/ZH parity, bidirectional code-documentation synchronization, and GitHub Actions pipelines defined in [ADR-0003](../ADR/0003-bilingual-documentation-parity-contract.md) and [ADR-0009](../ADR/0009-bidirectional-doc-code-sync-and-ci-gates.md).

## 1. Owned Source Scope

- **Gate Runner & Shared Scanners**: `scripts/run-doc-gates.mjs`, `scripts/doc-sync-shared.mjs`, `scripts/ts-source-scan.mjs`, `scripts/translation-markdown.mjs`
- **Verification Gates**: `scripts/check-file-lines.mjs`, `scripts/verify-translation-pairing.mjs`, `scripts/verify-doc-links.mjs`, `scripts/verify-doc-catalog.mjs`, `scripts/verify-type-equiv.mjs`, `scripts/verify-doc-typecheck.mjs`, `scripts/verify-doc-code-coupling.mjs`
- **Ownership & Contract Manifests**: `scripts/doc-code-map.json`, `scripts/type-equiv.manifest.json`, `package.json` (includes `katex` for client-side math typesetting)
- **GitHub Actions Workflows**: `.github/workflows/ci.yml`, `.github/workflows/doc-code-sync.yml`, `.github/workflows/docs-i18n.yml`

## 2. Gate Execution Matrix

`pnpm run doc:sync` runs all seven deterministic checks concurrently:

| Gate ID | Script | Failure Condition |
| :--- | :--- | :--- |
| `file-lines` | `scripts/check-file-lines.mjs` | Any non-lock text file exceeds 500 lines |
| `translation-pairing` | `scripts/verify-translation-pairing.mjs` | Missing EN/ZH/YAML sibling, structural mismatch, or unstamped `.i18n.yaml` section hash |
| `doc-links` | `scripts/verify-doc-links.mjs` | Broken relative Markdown link/anchor, `#L123` line link, missing inline repo path, broken `doc/` ref in code, or missing `@see` on an entrypoint |
| `doc-catalog` | `scripts/verify-doc-catalog.mjs` | Any mismatch between code and `doc/architecture.md` across API routes, HTTP methods, UI pages, SQLite tables/columns, scripts, card counts, or unowned source files |
| `type-equiv` | `scripts/verify-type-equiv.mjs` | Any `ts type-equiv` block drifts from its TypeScript source declaration or 1:1 manifest |
| `doc-typecheck` | `scripts/verify-doc-typecheck.mjs` | Any `ts check` block fails `tsc --noEmit` against `tsconfig.json` |
| `doc-code-coupling` | `scripts/verify-doc-code-coupling.mjs` | Subsystem code changed without paired docs, docs changed without paired code, or `doc/code-doc-sync.yaml` is unstamped |

## 3. Contributor Workflow

```bash
# 1. Edit code and paired EN + ZH documentation together
# 2. Re-stamp all .i18n.yaml files and doc/code-doc-sync.yaml
pnpm run doc:sync:stamp

# 3. Verify the full parallel gate graph locally (identical to CI)
pnpm run doc:sync
```

When a commit genuinely performs an internal behavior-preserving refactor or a pure prose typo fix without requiring a counterpart change, include an explicit commit trailer such as `Doc-Sync-Ack: runner-and-privacy -- internal variable rename with no contract or behavior change`. Structural, contract, catalog, link, and snippet compilation gates never accept overrides.

## 4. Verified Usage Example

```ts check
import { SafeIdentifierSchema } from "@/core/contracts/common";

const subsystemId = SafeIdentifierSchema.parse("ci-and-governance");
void subsystemId;
```
