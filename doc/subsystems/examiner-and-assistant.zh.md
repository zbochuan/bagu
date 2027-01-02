# 考官追问与面试助手子系统

[English](examiner-and-assistant.md) | 中文

**examiner-and-assistant** 子系统负责将苏格拉底式考官追问与评分标准评估职责解耦，强制校验会话内证据引用，提供确定性离线静态评分回退，并支持接入本机 ChatGPT（Codex CLI）或 Claude（Claude Code）订阅（遵循 [ADR-0006](../ADR/0006-runner-trust-boundary-and-data-privacy.zh.md) 与 [ADR-0007](../ADR/0007-rubrics-evidence-and-evaluation.zh.md)）。

## 1. 归属源码范围

- **契约与订阅注册表**：`src/core/contracts/llm.ts`、`src/core/assistant-status.ts`、`src/core/subscriptions.ts`、`src/core/stream-lines.ts`
- **评分标准与弱点引擎**：`src/core/assessment/expression.ts`、`src/core/assessment/prefill.ts`、`src/core/assessment/rubric.ts`、`src/core/assessment/weakness.ts`
- **应用编排服务**：`src/application/examiner.ts`、`src/application/evaluation.ts`、`src/application/assistant.ts`
- **模型与 CLI 适配器**：`src/infrastructure/llm/outbound-client.ts`、`src/infrastructure/llm/configured-client.ts`、`src/infrastructure/llm/api-key-store.ts`、`src/infrastructure/llm/connection-test.ts`、`src/infrastructure/llm/codex.ts`、`src/infrastructure/llm/codex-stream.ts`、`src/infrastructure/llm/claude.ts`、`src/infrastructure/llm/cli.ts`、`src/infrastructure/llm/subscription-login.ts`、`src/infrastructure/llm/examiner.ts`、`src/infrastructure/llm/evaluator.ts`、`src/infrastructure/llm/eval-check.ts`
- **BFF 接口路由**：`src/app/api/chatgpt/route.ts`、`src/app/api/claude/route.ts`、`src/app/api/settings/route.ts`、`src/app/api/settings/test/route.ts`、`src/app/api/_lib/assistant.ts`、`src/app/api/_lib/subscription.ts`

## 2. 权威类型契约

来源：`src/core/contracts/llm.ts`

```ts type-equiv
const PayloadPreviewSchema = z.object({
  role: LlmRoleSchema,
  policyApplied: PrivacyPolicySchema,
  destination: z.string(),
  includedSections: z.array(z.string()),
  excludedSections: z.array(z.string()),
  redactions: z.array(RedactionFindingSchema),
  estimatedTokens: z.number().int().nonnegative(),
  sanitizedPayload: z.string(),
  blocked: z.boolean(),
  blockReason: z.string().nullable(),
});
type PayloadPreview = z.infer<typeof PayloadPreviewSchema>;

const EvaluatorResponseSchema = z.object({
  assessments: z.array(EvaluatorCriterionOutputSchema),
  interview_feedback: InterviewFeedbackSchema,
  suggested_rating: FsrsRatingSchema.nullable(),
  suggested_rating_reason: z.string().nullable(),
  proposed_tasks: z
    .array(
      z.object({
        skill_id: SafeIdentifierSchema,
        task_key: SafeIdentifierSchema,
        title: z.string().min(1),
        prompt: z.string().min(1),
        success_condition: z.string().min(1),
      }),
    )
    .default([]),
  model: z.string(),
  prompt_version: z.string(),
});
type EvaluatorResponse = z.infer<typeof EvaluatorResponseSchema>;
```

来源：`src/core/subscriptions.ts`

```ts type-equiv
const subscriptions = {
  chatgpt: {
    name: "ChatGPT", cli: "Codex", baseUrl: "https://chatgpt.com",
    bin: "BAGU_CODEX_BIN", help: "https://developers.openai.com/codex/auth/",
  },
  claude: {
    name: "Claude", cli: "Claude Code", baseUrl: "https://claude.ai",
    bin: "BAGU_CLAUDE_BIN", help: "https://code.claude.com/docs/en/setup",
  },
} as const;

type Connection = {
  status: "connected" | "missing" | "api_key" | "signed_out" | "pending" | "failed";
  url?: string;
};
```

## 3. 考官、评估器与订阅连接不变量

1. **角色隔离与证据审计**：`LlmEvaluatorPort` 不接收考官的主观结论暗示；每条评分点判定均须通过 `validateAssessmentsAgainstRubric` 核验会话内真实 `evidence_ids`，任何伪造证据或推翻确定性测试失败的输出都会自动降级为离线静态/手动复盘。
   - 编程提问与解答保留在对话中，不参与追问、评分、表达分析或证据引用。离线时仅解释上次运行的语法错误和行号，不计为提示。没有可用诊断时会建议运行代码或连接助手。已连接助手的解答按提示计入独立性判断。助手在当前隐私策略允许的范围内接收本次问题、题面、代码草稿和简要语法诊断。运行日志、过往对话和参考解保留在本地。
2. **官方 CLI 凭据托管**：`bagu` 不落盘任何订阅 OAuth 令牌，浏览器登录授权完全由本机官方 `codex` 与 `claude` CLI 管理（支持通过 `BAGU_CODEX_BIN` / `BAGU_CLAUDE_BIN` 指定路径）；切回 `local_only` 即刻停止外发共享且不影响 CLI 登录态。
3. **流式进度与安全取消**：提示与追问通过 `src/core/stream-lines.ts` 传输 NDJSON 增量文本；中途取消会立即释放会话占用锁并完整保留已保存草稿。
4. **隔离密钥、连通性自检与严苛度动态追问**：用户填写的 API Key 仅以 `0600` 权限保存在 `data/llm-secrets.json` 并绑定 `(providerId, normalizedBaseUrl)`，绝不在 `/api/settings` 或 `/api/export` 备份中返回或写入日志。`POST /api/settings/test` 在强制遵守 HTTPS、显式授权与隐私策略边界的前提下检测连通性、鉴权状态与响应延迟。选中的服务尚未获得授权时，助手显示离线，并提示用户在设置中检查共享权限。`src/application/examiner.ts` 按会话严苛度动态驱动追问轮次（`gentle=2`、`standard=3`、`pressure=4`），并尊重考官返回的 `suggestedAction`（支持 `[[READY_FOR_CHECKLIST]]` 提前收敛），避免进入复盘或清单对比时仍误发追问消息。
5. **仅含框架维度的八股大纲提示**：对 `bagu` 题卡请求 `tier: "outline"` 时直接返回仅含主题标签的精选 `outline` 提示（缺失时回退为中性框架提示），不调用大模型、不泄露结论或公式，如实写入 `hint_request` 观测并在 `deriveConservativeSuggestedRating` 中计入辅助回忆；在 `card_prompt` 开场后，离线追问从 `follow_up_prompts[0]` 开始，并在达到严苛度对应追问轮次前保持 `DRILL_DOWN` 锁定状态，切换时不再附带未回答的追问。
   - 两数之和的离线提示衔接 Python 第 04 课。**关键 API** 说明如何先在字典中查找补数，再存入当前下标。**伪代码** 引导学员推演不同下标对应相同数值的情况。旧快照缺少这些提示时，只要评分清单中有技能以 `algo.` 开头，即使推理技能是 `python.dicts_lookup`，也会使用该快照自己的推理标准生成提示。
   - 在 **Top-K Largest with Python heapq** 中，**关键 API** 列出可用的堆操作。**伪代码** 提示学员在 `k` 非正时返回空列表，用最小堆保留最多 `k` 个值，分别计入重复值，最后按降序返回结果。旧草稿保留原快照，离线时会收到涵盖相同步骤的简短提示。两种提示均计入辅助记录。
6. **确定性表达结构反馈**：`src/core/assessment/expression.ts`（`analyzeExpressionStructure`、`formatExpressionFeedback`、`mergeExpressionFeedback`）对中英文作答进行结论先行、层次结构与 90s 篇幅冗长度启发式分析；`buildStaticRubricDebrief` 与 `EvaluatorAdapter`（系统提示词、离线回退与 LLM 输出合并）均会将具体表达改进建议写入 `interview_feedback.expression`。
7. **证据与迁移。** 离线 `computeDeterministicPrefills` 仅在无辅助、有测例和观察记录的 AC 或 WA 时，对尚未评分的 `correctness` 提出建议。解释和复杂度需独立证据。建议 Good 要求所有必评项都通过。`src/application/transfer.ts` 按技能和会话汇总，在首次记录薄弱点后寻找第一次符合条件的独立变式练习。之后的成功不能覆盖首次失败。模型与离线评级在建议回忆成功前都要检查必评项是否完整。练习过程中使用过 L1 即计入辅助，最终评级仍由用户决定。变式在作答前已有揭晓记录时，即使清除了原始内容也不计入迁移。后来的揭晓不影响之前已完成的检验。评估和结算使用重做开始时保存的 `retryAfterReveal` 判断是否借助过原题答案，丢弃原草稿不会改变这项判断。
   - 清除涉及 L1 的档位变更记录后，`clearedL1` 仍会限制建议评级，并将本次作答排除在独立迁移检验之外。模型请求不会包含已删除的观察记录。

## 4. 可编译调用示例

```ts check
import { isSubscription, subscriptions } from "@/core/subscriptions";
import { validateAssessmentsAgainstRubric } from "@/core/assessment";

const hasCodex = isSubscription("chatgpt") && subscriptions.chatgpt.bin === "BAGU_CODEX_BIN";
const validated = validateAssessmentsAgainstRubric({
  sessionId: "sess_demo",
  cardId: "attention.self",
  rubricRevision: 1,
  rubric: [
    {
      id: "scaling",
      skill_id: "attention.scaling",
      required: true,
      title: "Dot-product scaling",
      description: "",
      criteria: ["Scale by 1/sqrt(d_k) before softmax."],
    },
  ],
  outputs: [],
  validEvidenceIds: new Set(["obs_run_1"]),
  evaluatorType: "static",
  evaluatorModel: null,
  promptVersion: null,
  createdAt: "2026-12-28T00:00:00.000Z",
  nextId: (prefix) => `${prefix}_1`,
});
void hasCodex;
void validated.coverageComplete;
```
