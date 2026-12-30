# 题库与题卡同步子系统

[English](content-and-cards.md) | 中文

**content-and-cards** 子系统负责解析 `content/` 下由 Git 管理的 Markdown/YAML 题卡与速查表，计算确定性组件摘要，并遵循 [ADR-0008](../ADR/0008-content-revisions-and-index-sync.zh.md) 将活跃版本与不可变快照原子同步至 SQLite。

## 1. 归属源码范围

- **契约与热题元数据**：`src/core/contracts/card.ts`、`src/core/hot100.ts`
- **纯函数解析与差异规划**：`src/core/content/index.ts`、`src/core/content/parser.ts`、`src/core/content/validation.ts`、`src/core/content/hash.ts`、`src/core/content/planner.ts`、`src/core/content/intake-types.ts`、`src/core/content/intake.ts`、`src/core/content/mastery.ts`
- **文件系统扫描与事务同步**：`src/infrastructure/content/sync.ts`、`src/infrastructure/content/scanner.ts`、`src/infrastructure/content/cheatsheets.ts`、`src/infrastructure/content/intake-writer.ts`、`src/infrastructure/content/card-mastery.ts`、`src/infrastructure/content/cli.ts`
- **BFF 接口路由**：`src/app/api/cards/route.ts`、`src/app/api/cards/intake/route.ts`、`src/app/api/cheatsheets/route.ts`、`src/app/api/sync/route.ts`

## 2. 权威类型契约

来源：`src/core/contracts/common.ts`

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

来源：`src/core/contracts/card.ts`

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

## 3. 同步核心不变量

1. **题卡身份稳定不变**：移动或重命名 Markdown 文件仅按 `card_id` 更新 `content_path`，不会重置 FSRS 复习排期或历史训练记录。
2. **组件摘要独立计算**：题面正文、测试用例与评分标准分别计算哈希（`content_hash`、`fixtures_hash`、`rubric_hash`）并汇总为 `active_snapshot_digest`；修改实质内容却复用旧版本号会触发 `REVISION_CONFLICT`。
3. **故障闭合扫描**：遇到重复 `card_id`、越出 `content/` 的路径穿越、未授权判题器标识或未经 `confirmEmptyArchive` 确认的空库扫描时，均在写入 SQLite 前直接中止并保留上一版有效索引。
4. **可选八股参考范本字段**：`CardFrontmatterSchema` 与 `CardSnapshotPayloadSchema` 支持可选的严格 `reference_answer` 结构（直觉解析、ASCII/Mermaid 图解、三段式 90 秒口述范本与踩坑对比），仅在字段存在时计入 `contentHash`，确保既有题卡摘要保持不变。
5. **力扣专题中英文双语检索**：`src/core/hot100.ts` 通过 `formatHot100Topic(topic, locale)` 将全部中文专题映射为英文名称，`src/core/content/mastery.ts` 中的 `filterCards` 同时匹配原始中文专题与英文专题名。
6. **2 小时 Python 3.12 语法速成课程**：`content/syntax-drills/pycourse-01-*.md` 至 `pycourse-12-*.md`（12 张可运行 `syntax_drill` 题卡，`domain: python_basics`，每节 10 分钟共 120 分钟）配套 `content/cheatsheets/python-syntax-crash-course.md` 速查表。`src/core/content/mastery.ts` 中的 `resolveCardTopicGroup` 将 `lesson-01`..`lesson-12` 聚合为 4 个有序的 30 分钟学习模块（`Part 1`–`Part 4`）。
7. **学习模式完成态 `studied` 标记**：`computeCardMasteryMap` 与 `loadCardMasteryMap` 将仅在学习模式完成的题卡单独标记为 `"studied"`（优先级 `weakness > draft > due > mastered > studied > unpracticed`），并在 `TopicGroupSummary` 中统计 `studiedCount`，同时保持实战模式专属的 `passedCardIds()` 与 FSRS `mastered` 语义不变。

## 4. 可编译调用示例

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
