# Architecture Decision Records (ADR)

English | [中文](README.zh.md)

`Accepted` records an agreed design. See the [project roadmap](../../README.md) for delivery status. ADR-0001 and ADR-0002 preserve the original rationale. Where a later decision revises a specific rule, follow the later record. Other provisions remain in effect.

## ADR index

| ID | Title | Status | Scope |
| :--- | :--- | :--- | :--- |
| [ADR-0001](0001-product-shape-and-examiner-centric-workspace.md) | Product shape and examiner-centric workspace | Partially superseded by ADR-0004–0008 and ADR-0010 | Product rationale and interaction design |
| [ADR-0002](0002-local-first-dual-store-and-core-architecture.md) | Local-first dual-store and core architecture | Partially superseded by ADR-0004–0008 | Technology stack, dual-store and editor |
| [ADR-0003](0003-bilingual-documentation-parity-contract.md) | Bilingual documentation parity contract and CI gate | Accepted | Documentation governance |
| [ADR-0004](0004-card-skill-review-item-and-assessment.md) | Cards, skills, review items and assessment | Accepted, partially revised by ADR-0010 | Domain model, FSRS and planning |
| [ADR-0005](0005-session-lifecycle-and-recovery.md) | Session lifecycle, guided review and recovery | Accepted, partially revised by ADR-0010 | Modes, transitions, completion and release scope |
| [ADR-0006](0006-runner-trust-boundary-and-data-privacy.md) | Runner trust boundary and local data privacy | Accepted | Execution, tensor checks and data access |
| [ADR-0007](0007-rubrics-evidence-and-evaluation.md) | Rubrics, evidence and evaluation quality | Accepted | Scoring, verification and calibration |
| [ADR-0008](0008-content-revisions-and-index-sync.md) | Content revisions and index synchronization | Accepted | Content identity, snapshots and publication |
| [ADR-0009](0009-bidirectional-doc-code-sync-and-ci-gates.md) | Bidirectional code-documentation synchronization and CI gates | Accepted | Living architecture catalogs, contract equivalence and co-change CI |
| [ADR-0010](0010-desktop-english-first-and-goal-oriented-navigation.md) | Desktop scope, English-first interface, goal-oriented navigation and daily plan | Accepted | Supported devices, interface language, navigation, Planner inputs and interface baseline |

## Lifecycle rules

- Preserve the rationale of an accepted record. Document major changes in a new ADR. Mark a full replacement as `Superseded by ADR-XXXX`. For a partial replacement, link the new decisions and specify the affected scope in both records.
- Follow the [bilingual pairing contract](../i18n/translation-rules.md). Update `.md`, `.zh.md` and `.i18n.yaml` together and run `pnpm run verify-translation-pairing`.
- Use the [shared terminology](../i18n/terminology.md) for domain concepts.
