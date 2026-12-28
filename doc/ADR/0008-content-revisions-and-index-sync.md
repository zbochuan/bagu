# ADR-0008: Content revisions and index synchronization

English | [中文](0008-content-revisions-and-index-sync.zh.md)

| Field | Value |
| :--- | :--- |
| Status | Accepted |
| Date | 2026-12-28 |
| Revises | [ADR-0001](0001-product-shape-and-examiner-centric-workspace.md) sections 2.3, 2.5 and [ADR-0002](0002-local-first-dual-store-and-core-architecture.md) section 2.3 |

## 1. Ownership and identity

A filename can change while the exercise stays the same. A scoring rule can change while the file stays in place. A content hash detects change but cannot decide whether two attempts test the same ability.

| Store | Authoritative data |
| :--- | :--- |
| Git-managed `content/` | Published Markdown/YAML cards with immutable `card_id`, `content_revision`, `rubric_revision`, `source` (`seed`, `manual`, `generated`), skills, task keys and fixture references. |
| SQLite index | Rebuildable paths, slugs, hashes and active revision pointers. The `cards.id` column stores the authored `card_id`. |
| SQLite runtime | Local candidates, archive metadata, immutable revision snapshots referenced by sessions, observations, assessments, review items and logs. Back up separately from Git. |

Snapshot the resolved prompt, fixtures, rubric and skill mapping by digest when first referenced. Hash referenced assets as well as the card file. Each session pins that digest. Preserve historical feedback against the original criteria. Apply [retention rules](0006-runner-trust-boundary-and-data-privacy.md) to user evidence separately. Do not copy private drafts into published cards.

## 2. Synchronization rules

At startup, on explicit refresh and after publication, scan the complete manifest and validate changed files and dependencies. Reject duplicate IDs, paths outside the content root, invalid references and executable fixtures. Report paths and reasons. An incomplete or invalid scan retains the previous index and cannot archive anything. A valid empty library requires explicit confirmation before bulk archival.

Apply a valid diff in one SQLite transaction. Repeating the scan must produce no further changes. Detect changes during a scan and retry before committing. Keep runtime rows independent of index rebuilds.

| Change | Consequence |
| :--- | :--- |
| Rename or move | Match by ID, update the path and preserve history and dates. |
| Wording or example edit | Advance the content revision. Preserve compatible review items and schedules. |
| Change a criterion or fixture | Advance the affected revision. New attempts use the new snapshot. Pending attempts and historical assessments keep the old one. |
| Change the skill or success condition | Flag affected tasks for compatibility review and suspend them from the queue. Keep compatible items or retire old ones and create new IDs. Preserve prior logs. |
| Delete, switch branches or restore | Set `archived_at` for missing cards after a successful scan. Suspend their items. On return, clear the archive marker and resume compatible items. Never cascade-delete history. |

Previously seen revisions may reappear on checkout. A reused revision number with different material for the same component is a conflict. Compare component digests, request a new revision and keep the last valid index until resolved. Assign a new card ID if the underlying exercise is replaced entirely.

## 3. Candidate publication and recovery

1. Save generated Syntax Drills and Intake drafts in SQLite. Match normalized task keys and skill IDs against published cards and open candidates. Reuse exact matches and present uncertain matches for review. Keep evidence links local.
2. Show the proposed content, target path, rubric and [declarative tests](0006-runner-trust-boundary-and-data-privacy.md). Require approval before publication. Validate a staged file, reserve its ID, record a pending publication and publish by atomic rename on the same filesystem without overwriting an existing file.
3. Rescan and mark the candidate published only after the index commits. The filesystem and SQLite have separate commit points. On restart, reconcile by ID and digest. Finish a matching publication, retry a missing file from the approved draft or flag a conflict. Never publish a second copy.

**Trade-off and checks.** Snapshots increase disk use and revision checks add authoring work. Test rename, delete and restore, duplicate IDs, a changed rubric mid-session, a failed scan and interruption between rename and index commit. Verify the saved debrief, due dates and number of published cards after recovery.
