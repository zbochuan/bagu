# Content and Cards Subsystem

English | [中文](content-and-cards.zh.md)

The **content-and-cards** subsystem parses Git-authored Markdown/YAML cards and cheatsheets under `content/`, computes deterministic component digests, and synchronizes active revisions and snapshots into SQLite per [ADR-0008](../ADR/0008-content-revisions-and-index-sync.md).

## 1. Owned Source Scope

- **Contracts & Metadata**: `src/core/contracts/card.ts`, `src/core/hot100.ts`
- **Pure Parsing & Diff Planning**: `src/core/content/index.ts`, `src/core/content/parser.ts`, `src/core/content/validation.ts`, `src/core/content/hash.ts`, `src/core/content/planner.ts`, `src/core/content/intake-types.ts`, `src/core/content/intake.ts`, `src/core/content/mastery.ts`
- **Filesystem Scanner & Transactional Sync**: `src/infrastructure/content/sync.ts`, `src/infrastructure/content/scanner.ts`, `src/infrastructure/content/cheatsheets.ts`, `src/infrastructure/content/intake-writer.ts`, `src/infrastructure/content/card-mastery.ts`, `src/infrastructure/content/cli.ts`
- **BFF Endpoints**: `src/app/api/cards/route.ts`, `src/app/api/cards/intake/route.ts`, `src/app/api/cheatsheets/route.ts`, `src/app/api/sync/route.ts`

## 2. Authoritative Contracts

Source: `src/core/contracts/common.ts`

```ts type-equiv
const CardTypeSchema = z.enum([
  "leetcode",
  "ai_coding",
  "syntax_drill",
  "bagu",
]);
type CardType = z.infer<typeof CardTypeSchema>;

const CardSourceSchema = z.enum(["seed", "manual", "generated"]);
type CardSource = z.infer<typeof CardSourceSchema>;
```

Source: `src/core/contracts/card.ts`

```ts type-equiv
const SyncReportSchema = z.object({
  ok: z.boolean(),
  added: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
  moved: z.number().int().nonnegative(),
  archived: z.number().int().nonnegative(),
  restored: z.number().int().nonnegative(),
  unchanged: z.number().int().nonnegative(),
  compatibilityFlagged: z.number().int().nonnegative(),
  errors: z.array(SyncErrorItemSchema),
  syncedAt: z.string(),
  manifestHash: z.string().optional(),
});
type SyncReport = z.infer<typeof SyncReportSchema>;
```

## 3. Synchronization Invariants

1. **Immutable Card Identity**: Moving or renaming a Markdown file updates `content_path` by `card_id` without resetting review schedules or session history.
2. **Component Digest Separation**: Prompt body, fixtures, and rubric criteria are hashed independently (`content_hash`, `fixtures_hash`, `rubric_hash`) and combined into `active_snapshot_digest`. Reusing a revision integer after changing material raises `REVISION_CONFLICT`.
3. **Fail-Closed Scan**: Duplicate `card_id` values, path traversal outside `content/`, unapproved comparator IDs, or empty-library scans without `confirmEmptyArchive` abort before mutating SQLite.
4. **Optional Bagu Model Answers**: `CardFrontmatterSchema` and `CardSnapshotPayloadSchema` accept an optional strict `reference_answer` object (intuition, ASCII/Mermaid diagram, 3-part 90s spoken script, and pitfall comparisons) included in `contentHash` only when present so legacy cards retain unchanged digests.
5. **Bilingual Hot 100 Topic Search**: `src/core/hot100.ts` maps every Chinese Hot 100 topic label to its canonical English name via `formatHot100Topic(topic, locale)`, and `filterCards` in `src/core/content/mastery.ts` matches queries against both the original Chinese topic and the displayed English label.
   - For each skill, `filterCards` matches the raw ID and the label produced by `formatSkillLabel` in `src/core/content/skill-label.ts`. Labels use the last segment of the ID with underscores and hyphens replaced by spaces. Matching ignores case and respects the other filters.
6. **2-Hour Python 3.12 Syntax Review Course**: `content/syntax-drills/pycourse-01-*.md` through `pycourse-12-*.md` (12 runnable `syntax_drill` cards, `domain: python_basics`, 10m each = 120m total) pair with `content/cheatsheets/python-syntax-crash-course.md`. `resolveCardTopicGroup` in `src/core/content/mastery.ts` groups `lesson-01`..`lesson-12` into 4 ordered 30-minute roadmap modules (`Part 1`–`Part 4`). A search for `04` or `12` matches text on these lessons and other cards outside Hot 100. Hot 100 cards use exact problem numbers for numeric searches. Prefixing a number with `#` (such as `#1`) limits results to that Hot 100 problem. All active filters still apply.
7. **Independent practice.** Completed sessions qualify as studied. The internal `mastered` badge requires a completed full Practice run with live passing test evidence, no hints, lookup, solution exposure, L1 or Again rating. Scheduling intervals alone never imply a pass. Weaknesses with a task key apply to that task only. Priority remains `weakness > draft > due > mastered > studied > unpracticed`.
   - A card with both an active weakness and an unfinished session appears under **Active Weakness** and **Draft in Progress**. The topic counts it once in each category, even if the card has multiple drafts. Continue opens the latest draft.

The 129 seed cards include 12 Python lessons and five separate short drills. Each lesson keeps its worked syntax examples above `## Task`. The task includes the function contract and a concrete input and output so Practice can stand alone. Lesson 04 and Two Sum rehearse the same search. The separate `drill.python_count_pairs` exercise asks for the number of distinct index pairs and checks repeated values, signs, and empty input. Its rubric separates valid pairs from tracking frequencies.

Two Sum now also checks `python.dicts_lookup`. Lessons 09, 11 and 12 assess ordering groups, selecting a value with a heap, and computing tree depth separately from their other skills. Existing installations flag the four changed skill mappings for compatibility review under [ADR-0008](../ADR/0008-content-revisions-and-index-sync.md). Prior attempts retain their original snapshots.

## 4. Verified Usage Example

```ts check
import { parseCardMarkdown } from "@/core/content";
import { CardFrontmatterSchema } from "@/core/contracts/card";

const sampleFrontmatter = CardFrontmatterSchema.parse({
  card_id: "drill.slice",
  slug: "drill-slice",
  type: "syntax_drill",
  title: "Slice reversal",
  domain: "python",
  difficulty: "easy",
  content_revision: 1,
  rubric_revision: 1,
  skill_ids: ["python.slicing"],
  task_key: "drill.slice",
});

const parsed = parseCardMarkdown(
  `---\ncard_id: ${sampleFrontmatter.card_id}\nslug: drill-slice\ntype: syntax_drill\ntitle: Slice reversal\ndomain: python\ndifficulty: easy\ncontent_revision: 1\nrubric_revision: 1\nskill_ids: [python.slicing]\ntask_key: drill.slice\n---\nReverse an array slice.\n`,
  "content/syntax-drills/drill-slice.md",
);
if (parsed.ok) {
  void parsed.card.snapshotDigest;
}
```
