# ADR-0003: Bilingual Documentation Parity Contract & CI Gate

English | [中文](0003-bilingual-documentation-parity-contract.zh.md)

| Field | Value |
| :--- | :--- |
| Status | Accepted |
| Date | 2026-12-28 |
| Scope | Documentation Governance, Bilingual Parity Verification & GitHub Actions CI |

## 1. Context

`bagu` maintains all Architecture Decision Records (`doc/ADR/`), documentation governance rules (`doc/i18n/`), and repository entry docs (`README`) in both **English** and **Simplified Chinese**. Without mechanical enforcement, bilingual repositories inevitably suffer silent drift: one language gets updated during fast iteration while the other lags behind with outdated product shapes or architecture claims.

To solve this deterministically, we researched and adopted the **bilingual translation pairing contract** proven in `deepseek-ai/deepseek-harness`.

## 2. Decision

### 2.1 Sibling Triplet Contract

Every scoped documentation unit resides in the same directory as three sibling files (except [`doc/i18n/terminology.md`](../i18n/terminology.md), which maps English and Chinese terms side by side):

- `<name>.md` — Authoritative English document.
- `<name>.zh.md` — Authoritative Simplified Chinese document.
- `<name>.i18n.yaml` — Auto-generated consistency record storing whole-document and per-section SHA-256 hashes for both languages.

Both languages hold **equal authority**. Edits may start in either language, provided the counterpart is updated to identical substance and `<name>.i18n.yaml` is re-stamped before merge.

### 2.2 Mechanical Verification (`scripts/verify-translation-pairing.mjs`)

A zero-dependency Node.js CLI (`pnpm run verify-translation-pairing`) enforces five deterministic checks across all scoped pairs:

1. **Triplet Completeness**: Fails if any `.md`, `.zh.md`, or `.i18n.yaml` sibling is missing or orphaned.
2. **Canonical Language Switcher**: Requires `English | [中文](<name>.zh.md)` or `[English](<name>.md) | 中文` immediately after the top-level H1 heading.
3. **1-to-1 Section Hierarchy**: Heading count and exact depth sequence (`H1`–`H6`) must match identically across EN and ZH.
4. **Block-Level Structural Parity**: Within every section, fenced code block counts and language tags, Markdown table counts and `columns x rows` dimensions, bullet list item counts, and ordered list item counts must match 1-to-1.
5. **Per-Section SHA-256 Drift Detection**: Compares every section's normalized hash against `<name>.i18n.yaml`. Editing one side without syncing the counterpart and running `pnpm run verify-translation-pairing --write` fails immediately with the exact drifted section index and heading.

### 2.3 GitHub Actions CI Gate (`.github/workflows/docs-i18n.yml`)

Every `push` to `main` and every `pull_request` touching `doc/`, `README*`, or the verification script triggers the **Docs Bilingual Parity CI** workflow:

- Executes `node scripts/verify-translation-pairing.mjs` in read-only mode to enforce triplet completeness, structural parity, and hash integrity.
- Runs a Pull Request triplet guard verifying that markdown edits never merge without an updated `.i18n.yaml` stamp and surfacing an explicit warning whenever only one language file appears in the PR diff.

## 3. Consequences

### Positive

- Guarantees mechanically that English and Chinese product specs and ADRs never drift silently across commits or PRs.
- Zero external runtime dependencies for the verification script, keeping CI fast (seconds) and reproducible locally.
- Per-section hashing pinpoints the exact section that drifted, making bilingual review fast for both humans and AI agents.

### Trade-offs & Risks

- **Mechanical vs. Semantic Equivalence**: Hashing and structural assertions prove that both files were updated together and share identical structure, while true semantic equivalence still relies on adhering to [`doc/i18n/translation-rules.md`](../i18n/translation-rules.md), [`doc/i18n/terminology.md`](../i18n/terminology.md), and PR review.
- **Explicit Stamp Step**: Authors must run `pnpm run verify-translation-pairing --write` after editing bilingual docs; forgetting this step fails CI by design.
