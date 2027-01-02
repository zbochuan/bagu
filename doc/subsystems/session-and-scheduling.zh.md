# 训练会话与间隔重复排期子系统

[English](session-and-scheduling.md) | 中文

**session-and-scheduling** 子系统负责管理训练会话状态机转移、防抖草稿乐观并发检查点、单次事务结算、`ts-fsrs` 间隔重复排期、SQLite 仓储实现以及整库 JSON 备份恢复（遵循 [ADR-0004](../ADR/0004-card-skill-review-item-and-assessment.zh.md) 与 [ADR-0005](../ADR/0005-session-lifecycle-and-recovery.zh.md)）。

## 1. 归属源码范围

- **核心契约与端口**：`src/core/contracts/common.ts`、`src/core/contracts/session.ts`、`src/core/contracts/backup.ts`、`src/core/ports.ts`
- **领域规则引擎**：`src/core/session/fsm.ts`、`src/core/session/bagu-prompt.ts`、`src/core/session/coding-question.ts`、`src/core/session/redo.ts`、`src/core/scheduling/policy.ts`、`src/core/scheduling/daily-plan.ts`、`src/core/cram.ts`
- **应用编排服务**：`src/application/sessions.ts`、`src/application/execution.ts`、`src/application/completion.ts`、`src/application/queries.ts`、`src/application/weakness-enrollment.ts`、`src/application/workspace.ts`、`src/application/container.ts`
- **SQLite 与 FSRS 适配器**：`src/infrastructure/db/schema.ts`、`src/infrastructure/db/client.ts`、`src/infrastructure/db/repositories/unit-of-work.ts`、`src/infrastructure/db/repositories/takeaway-repository.ts`、`src/infrastructure/db/repositories/backup.ts`、`src/infrastructure/fsrs/ts-fsrs-adapter.ts`
- **BFF 接口路由**：`src/app/api/sessions/route.ts`、`src/app/api/sessions/[id]/discard/route.ts`、`src/app/api/sessions/[id]/scratchpad/route.ts`、`src/app/api/command-center/route.ts`、`src/app/api/history/route.ts`、`src/app/api/history/activity/route.ts`、`src/app/api/takeaways/route.ts`、`src/app/api/export/route.ts`、`src/app/api/import/route.ts`、`src/app/api/evidence/delete/route.ts`、`src/app/api/weaknesses/[id]/route.ts`、`src/app/api/weaknesses/enroll/route.ts`

## 2. 权威类型契约

来源：`src/core/contracts/common.ts`

```ts type-equiv
const SessionStageSchema = z.enum([
  "CODING",
  "FOLLOW_UP",
  "PROMPT",
  "DRILL_DOWN",
  "CHECKLIST_DIFF",
  "GUIDED_REVIEW",
  "DEBRIEF",
  "PAUSED",
  "COMPLETED",
]);
type SessionStage = z.infer<typeof SessionStageSchema>;

const FsrsRatingSchema = z.enum(["again", "hard", "good", "easy"]);
type FsrsRating = z.infer<typeof FsrsRatingSchema>;
```

来源：`src/core/session/fsm.ts`

```ts type-equiv
const ALLOWED_TRANSITIONS: Record<SessionStage, readonly SessionStage[]> = {
  CODING: ["CODING", "FOLLOW_UP", "GUIDED_REVIEW", "DEBRIEF", "PAUSED"],
  FOLLOW_UP: ["FOLLOW_UP", "GUIDED_REVIEW", "DEBRIEF", "PAUSED"],
  PROMPT: ["PROMPT", "DRILL_DOWN", "CHECKLIST_DIFF", "GUIDED_REVIEW", "DEBRIEF", "PAUSED"],
  DRILL_DOWN: ["DRILL_DOWN", "CHECKLIST_DIFF", "GUIDED_REVIEW", "DEBRIEF", "PAUSED"],
  CHECKLIST_DIFF: ["CHECKLIST_DIFF", "GUIDED_REVIEW", "DEBRIEF", "PAUSED"],
  GUIDED_REVIEW: ["GUIDED_REVIEW", "CODING", "PROMPT", "DEBRIEF", "COMPLETED", "PAUSED"],
  DEBRIEF: ["DEBRIEF", "GUIDED_REVIEW", "COMPLETED", "PAUSED"],
  PAUSED: [
    "CODING",
    "FOLLOW_UP",
    "PROMPT",
    "DRILL_DOWN",
    "CHECKLIST_DIFF",
    "GUIDED_REVIEW",
    "DEBRIEF",
  ],
  COMPLETED: [],
};
```

来源：`src/core/ports.ts`

```ts type-equiv
interface FsrsPort {
  readonly schedulerVersion: string;
  readonly schedulerConfigJson: string;
  createInitialState(reviewItemId: string, now: Date): FsrsStateRecord;
  schedule(
    current: FsrsStateRecord,
    rating: FsrsRating,
    now: Date,
  ): FsrsScheduleResult;
  previewRatings(
    current: FsrsStateRecord,
    now: Date,
  ): Record<FsrsRating, FsrsScheduleResult>;
}
```

来源：`src/core/contracts/backup.ts`

```ts type-equiv
const BackupSchema = z.strictObject({
  format: z.literal("bagu-workspace"),
  version: z.literal(1),
  exportedAt: z.iso.datetime(),
  settings: AppSettingsRecordSchema,
  skills: z.array(SkillRecordSchema),
  cards: z.array(CardRecordSchema),
  snapshots: z.array(CardSnapshotRecordSchema),
  reviewItems: z.array(ReviewItemSchema),
  fsrsStates: z.array(FsrsStateRecordSchema),
  fsrsReviewLogs: z.array(FsrsReviewLogRecordSchema),
  sessions: z.array(SessionRecordSchema),
  observations: z.array(ObservationRecordSchema),
  messages: z.array(ExaminerMessageRecordSchema),
  assessments: z.array(AssessmentRecordSchema),
  weaknesses: z.array(WeaknessItemRecordSchema),
  takeaways: z.array(PersonalTakeawayRecordSchema).optional(),
  syncMeta: z.array(SyncMetaRecordSchema),
});
type WorkspaceBackup = z.infer<typeof BackupSchema>;
```

## 3. 生命周期、排期与备份规则

1. **乐观并发与异步结果保鲜**：每次写入会话状态均递增 `sessions.version`；事务外运行的评测器与模型调用绑定 `(pending_operation_id, version)`，过期响应自动丢弃。`resolveTransitionAfterSubmit` 接受按严苛度计算的 `targetProbes`（`targetProbesForStrictness`）以及可选的考官 `suggestedAction` 以支持提前收敛。
   - 在 `CODING` 阶段，向 `POST /api/sessions/[id]/answer` 传入 `intent: "question"` 即可针对已保存的代码提问。系统按原有操作标识和版本校验同时保存问题与解答，清空已发送的文字，保留代码、计时、运行结果、阶段和追问次数。省略意图仍按提交回答处理。进入 `FOLLOW_UP` 时未发送的问题仍可编辑，需明确发送回复才计入回答。
2. **幂等单次结算**：`completeSession` 在 `UnitOfWorkPort.runInTransaction` 单事务中提交；唯一索引 `uq_fsrs_review_logs_session_item` 保证同一 `(session_id, review_item_id)` 最多只写入一次 FSRS 排期。因手动修改评分重建复盘时，`completeSession` 复用 `collectUserAnswers`（`src/application/context.ts`）以保留表达结构反馈；`src/core/scheduling/policy.ts` 禁止学习模式或已查看答案的会话冒充无辅助回忆成功。 引导复习可以直接完成，沿用复盘的静态评分回退、事务和单次写入保护。 从学习清单结束会话时，同一事务生成静态复盘，跳过排期。处于暂停状态的会话需先恢复。 学习模式首次查看解法会记录已查看状态，并保留编码阶段。会话完成后停止追加练习证据。旧版在完成后记录的查表不会改变独立通过和迁移结果。课程续练会跳过当前计划绑定的草稿。
   - 练习评级预览采用调度器本次计算的时间基准。完成后，用该次记录的 `reviewedAt` 和 `nextStateJson` 中的到期时间计算复习间隔。上一次间隔取自先前状态的 `lastReview` 和到期时间。时间戳缺失或无效时按记录的排期天数展示，零天显示为 `<1d`。这些计算不改写已保存的记录。
3. **原子整库备份与恢复**：导出生成包含题卡快照的 `bagu-workspace` v1 JSON；导入在单事务替换前校验引用完整性，并将云端面试助手重置回 `local_only`。
4. **不计分试跑隔离**：`POST /api/sessions/[id]/scratchpad` 仅校验会话存在性并将自定义 Python 片段交由受控 `RunnerPort` 执行，不会推进会话阶段、写入观测记录或影响 FSRS 排期。
5. **八股练习模式单一焦点开场**：`src/core/session/bagu-prompt.ts` 会从八股题面剥离 H1 标题与 `### Key Concepts to Cover` 大纲，`startSession` 在练习模式下仅插入开放式总题作为开场首问（`source: "card_prompt"`），在无 `follow_up_prompts` 的学习模式下也不泄露大纲要点（回退至提取的问题或 `NEUTRAL_LEARNING_OPENING`），并提供 `resolveLearningOutlineVisible` / `resolveBaguPromptDisplay` 管理折叠状态；`canExpandBaguChecklist` 则在进入 `CHECKLIST_DIFF`、`DEBRIEF`、`GUIDED_REVIEW` 或 `COMPLETED` 前锁定评分要点。
6. **参考范本服务端脱敏与趁热重做判定**：`sessionSnapshot`（`src/app/api/_lib/adapters.ts`）在练习模式满足 `canRevealReferenceAnswer` 前移除 `reference_answer`（与 `canRevealSolution` 或八股清单解锁条件一致）；`shouldOfferRedoSession`（`src/core/session/redo.ts`）在放弃、暴露答案或存在 `partial`/`fail` 项时启用关联 `parentSessionId` 的隐藏答案重做入口。
7. **原子薄弱点入队与状态跃迁**：`weakness-enrollment.ts` 优先将薄弱技能关联到匹配的 3 分钟 `syntax_drill` 微操卡，幂等创建或复用 `skill_task` `ReviewItem`（并将 `proposed` 提升为 `confirmed`）；`completeSession` 支持在结算事务内一键入队复盘勾选项，并将 `weaknessTransitions` 持久化至 `DebriefSummary`，刷新后仍完整呈现 `Confirmed → Improving → Resolved` 跃迁反馈。 只有独立练习可以推进改善状态。完整语法练习按声明的时长计入计划，综合题中的单项检查最多计三分钟。直接关联已揭晓会话的重做不计为独立通过，也不会推进薄弱点状态。迁移统计批量读取所需评分字段与每个任务的最早揭晓时间，无需逐条读取草稿和测试内容。
8. **草稿感知、安全丢弃与队列推进**：`listActiveDrafts()` 枚举全部未完成会话（通过 `GET /api/cards` 返回 `activeDraftsByCardId`）。`discardDraft()`（`POST /api/sessions/[id]/discard`）在单事务内清理未完成会话及其观测事件与消息记录，同时拒绝丢弃已完成会话或已落盘评估/FSRS 日志的记录。已完成会话的 `getSessionDetail` 额外返回 `latestReviewLog`、`queueProgress` 与 `nextDue`，以驱动峰终收官卡片。
   - `GET /api/history` 默认按开始时间倒序列出最近 50 次会话及更早的全部未完成草稿。每次会话仅出现一次，同题不同草稿各自保留继续入口。显式指定正数 `limit` 时只返回最近的指定场数。复盘与考前冲刺共用批量读取的评估记录，冲刺内容仍覆盖全部历史。
   - 创建关联重做时，`retryAfterReveal` 记录原会话当时是否已揭晓答案。若原草稿已被丢弃，则无法启动关联重做。启动后再丢弃原草稿，已揭晓后的重做仍按有辅助处理，重做页继续隐藏答案。原会话稍后揭晓不影响此前的盲练。
   - 旧数据库升级和旧备份恢复按重做开始时或之前的 `solution_reveal` 事件回填，包括已清空内容的事件。仅当原会话已丢弃时，才采信本机静态或手动评估保存的 `retry after reveal` 标记。两者都缺失时，无法仅凭关联 ID 重建揭晓记录。
9. **个人避坑笔记、考前冲刺聚合与向后兼容备份**：一句话避坑笔记经由 `takeaway-repository.ts` 与 `/api/takeaways`（`GET`/`POST`/`DELETE`）持久化于 `personal_takeaways` 表（`session_id` 使用 `ON DELETE SET NULL` 并在 `discardDraft` 中解绑），在删除原始证据与丢弃草稿后均保留。`getHistory()` 调用 `src/core/cram.ts` 汇总全部 `Again`/`Hard` 复习记录（`listLogsByRatings`）、`partial`/`fail` 评分项（解析自各会话冻结的 `snapshotDigest`，证据已删项标记 `UNVERIFIABLE`）、未软删的 `syntax_lookup` 观测与按技能匹配（含全题通用笔记）的已保存笔记。`BackupSchema` 将 `takeaways` 设为可选字段，确保不含该字段的历史备份仍能通过精确校验和验证并顺利恢复。
   - 考前冲刺的个人笔记和 Again / Hard 题目会附带题卡领域，方便题库区分 `python_basics` 中的 Python 课程和其他语法练习。
10. **统一 Vim 默认关闭**：`AppSettingsRecordSchema`、`createDefaultSettings()`、Drizzle `appSettings` 与 SQLite 建表语句（`client.ts`）均将 `vimEnabled` 默认值统一为 `false`，保证首次进入编辑器默认为 Standard 键位，同时保留用户显式开启的设置。
11. **无需面试日期的每日计划排程规则**：`buildDailyPlan()`（`src/core/scheduling/daily-plan.ts`）在跳过暂缓/换题的到期复习时占位其 `card.id`，防止其在薄弱点或新题池中重复出现；对所有候选均执行预算校验（仅在无任何候选能装下时回退首个超预算任务）；并使用 `passedCardIds()`、`studiedCards()` 中标记为 `practiced` 的题卡 与整卡 `reviewedCardIds()` 的并集排除已评级的理论八股题卡，同时保持 `hotPassed` 仅统计 AC。 计划入口与连续下一题通过 `reuseDraft` 在事务内按题目、模式、复习项和父会话选择最近草稿，恢复已保存的快照。显式重新开始会保留旧草稿。返回今日时，`/api/command-center` 依据重复的 `resume` 参数按原顺序匹配当前仍符合条件的任务，跳过暂缓或失效项，不自动补入新题。`resumeSession` 仅在对应练习、模式和复习目标仍匹配时优先恢复原计划草稿。通过测试后尚未完成复盘，或另开同题单练并评分时，`plan-drafts.ts` 仍保留原计划中未完成的步骤。若同一题卡和复习目标还有另一份匹配的练习草稿，`hasSeparateDraft` 标明可以单独继续练习，计划仍保留原来的 `draftId`。未评分的到期题继续计入待复习数，下一题操作会跳过当前项。
12. **学习足迹**按完成时间 `endedAt` 倒序列出每次完成的学习和练习，同一毫秒按会话 ID 倒序。重做和同题多练各保留一条。`StudyEntry` 使用会话快照中的题名和类型，不含草稿、代码、答案或运行详情。每次练习的 `independentPass` 与 `passedCardIds()` 共用证据规则。清除原始证据后保留完成记录，失去通过依据的练习不再计为独立通过。恢复备份后从恢复的会话和证据重新查询。
   - `getCommandCenter()` 返回最近 186 天的完成记录。`firstActivityAt` 和 `lastActivityAt` 覆盖全部历史，无完成记录时均为 `null`。每条学习路线的 `studied` 按曾完成过的在库题目去重。`GET /api/history/activity` 接收 UTC ISO 时间 `from` 和 `to`，返回 `{ activity }`。区间 `[from, to)` 必须大于零且最多为 186 × 24 小时，客户端可将本地日期边界转换成 UTC 后翻页。

编程练习进入复盘或揭晓答案前，创建会话和查询详情的响应都隐藏参考解法、详细评分项、静态提示和后续追问。Python 课程还会隐藏语法速查。学习者仍可向考官主动索取提示。这些变化仅影响快照的展示，保留已存代码和历史快照。

短练推荐仅选择匹配技能且时长不超过 3 分钟的 `syntax_drill`。多技能微操题进行专项复习时保留原题意和时长，只评选中的技能。

编程专项检查的会话接口在复盘时才给出评分标准。大题上的短检查以原题作为上下文，只要求练习目标步骤。独立作答时，测例预览保留隐藏用例的编号用于归组结果，隐藏其输入和期望值。课程发送 `reuseDraft: "independent"`，只恢复辅助等级和追问强度匹配的最近一份独立练习草稿，包括从编码阶段暂停的草稿。使用过提示、查表、参考解或 L1 的草稿，以及关联重做的会话，均跳过。原有 `reuseDraft: true` 调用仍可跨阶段恢复会话。

清除会话证据或按时间清理观察记录时，若被清理的辅助档位变更涉及 L1，会话只在 `clearedL1` 中保留这一事实，原始内容替换为 `{}`。备份会保留该标记，恢复后这次练习仍计入已学，不计为独立通过。旧备份可依据尚存的档位变更判断，内容已清空的记录无法证明此前使用过 L1。

## 4. 可编译调用示例

```ts check
import { canTransition, initialStageForCardType, resolveTransitionAfterRun } from "@/core/session";
import { evaluateRatingPolicy } from "@/core/scheduling";

const startStage = initialStageForCardType("ai_coding");
const nextStage = resolveTransitionAfterRun("ai_coding", "AC", startStage);
const allowed = canTransition(nextStage, "DEBRIEF");
const policyCheck = evaluateRatingPolicy({
  mode: "practice",
  targetReviewItemId: "ri_card_attention.self",
  requestedRating: "good",
  solutionExposed: true,
});
void allowed;
void policyCheck.effectiveRating;
```
