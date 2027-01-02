# 系统架构参考手册

[English](architecture.md) | 中文

本文档是 `bagu` 当前实现状态的权威全景参考。历史设计取舍保留在[架构决策记录](ADR/README.zh.md)中，各子系统的详细契约由[子系统参考手册](subsystems/README.zh.md)维护。`scripts/run-doc-gates.mjs` 中的自动化 CI 门禁强制保证下文每张目录表与真实代码库保持 1:1 双射。

## 1. 分层拓扑与子系统归属

`bagu` 采用仅监听 `127.0.0.1` 的本地优先模块化单体架构：

- **展示层与 BFF（`src/app/`、`src/components/`）**：Next.js App Router 页面、CodeMirror 6 + Vim 训练工作台，以及受回环 `Host`/`Origin` 与 CSRF 校验保护的同源路由处理器。详见 [web-arenas](subsystems/web-arenas.zh.md)。
- **应用用例层（`src/application/`）**：管理事务边界、会话乐观并发版本号、面试助手流式占用锁与整库备份恢复编排。详见 [session-and-scheduling](subsystems/session-and-scheduling.zh.md) 与 [examiner-and-assistant](subsystems/examiner-and-assistant.zh.md)。
- **领域核心层（`src/core/`）**：纯 TypeScript 契约、会话状态机、评分标准校验、FSRS 排期策略、内容差异规划及外发隐私脱敏。
- **基础设施与 Python 判题层（`src/infrastructure/`、`runner/`）**：Drizzle/libSQL 持久化（`src/infrastructure/db/schema.ts`）、`ts-fsrs` 适配器、Codex/Claude CLI 与 HTTP 模型客户端，以及受控 Python 3.12 评测子进程（`runner/execute.py`）。详见 [content-and-cards](subsystems/content-and-cards.zh.md) 与 [runner-and-privacy](subsystems/runner-and-privacy.zh.md)。
- **质量与文档-代码同步门禁（`scripts/`、`.github/workflows/`）**：并行执行静态检查、双语配对、契约等价、目录双射与双向变更耦合 CI 门禁。详见 [ci-and-governance](subsystems/ci-and-governance.zh.md)。

## 2. 前端页面目录

`src/app/` 下的每个 Next.js 页面均与下表保持 1:1 映射，并由 `scripts/verify-doc-catalog.mjs` 机械校验。

<!-- catalog:ui-pages -->
| 路由 | 源文件 | 职责 |
| :--- | :--- | :--- |
| `/` | `src/app/page.tsx` | 今日作战台总览、到期复习队列、进行中会话恢复与迁移率指标 |
| `/bagu` | `src/app/bagu/page.tsx` | 重定向至 `/library?tab=theory` |
| `/bagu/[sessionId]` | `src/app/bagu/[sessionId]/page.tsx` | 多轮理论追问、清单对比与复盘工作台 |
| `/coding` | `src/app/coding/page.tsx` | 重定向至 `/library?tab=ai-coding` |
| `/coding/[sessionId]` | `src/app/coding/[sessionId]/page.tsx` | CodeMirror 6 + Vim 编辑器、Python 运行结果、提示与复盘面板 |
| `/drills` | `src/app/drills/page.tsx` | 重定向至 `/library?tab=drills` |
| `/drills/[sessionId]` | `src/app/drills/[sessionId]/page.tsx` | 通过测试后无需强制追问的短时语法微操工作台 |
| `/history` | `src/app/history/page.tsx` | 重定向至 `/review` |
| `/library` | `src/app/library/page.tsx` | 统一题库选题台，按标签切换 AI 手撕、力扣算法、理论八股与语法微操 |
| `/review` | `src/app/review/page.tsx` | 历史会话回看、痛点画像、考前冲刺错题本（Cram Mode）与 FSRS 复习时间线 |
| `/settings` | `src/app/settings/page.tsx` | 隐私策略、ChatGPT/Claude 订阅登录连接与整库 JSON 备份恢复 |

## 3. BFF HTTP 接口目录

`src/app/api/` 下的所有路由处理器及其导出的 HTTP 方法必须与下表严格 1:1 一致。所有写操作 `POST` 接口均强制要求同源请求头与 `x-bagu-csrf` 令牌。

<!-- catalog:api-routes -->
| 接口路径 | 方法 | 用途 |
| :--- | :--- | :--- |
| `/api/cards` | `GET` | 按题型、领域、能力、归档状态或关键字查询已索引题卡及掌握度状态 |
| `/api/cards/intake` | `GET, POST` | 查询 AI 提炼可用状态、从面经中提取候选八股卡，或校验并保存 Markdown 题卡至 `content/bagu/` |
| `/api/chatgpt` | `GET, POST` | 查询或发起本机 Codex CLI 登录以连接 ChatGPT 订阅面试助手 |
| `/api/cheatsheets` | `GET` | 获取从 `content/cheatsheets/` 同步的参考速查表列表 |
| `/api/claude` | `GET, POST` | 查询或发起本机 Claude Code 登录以连接 Claude 订阅面试助手 |
| `/api/command-center` | `GET` | 聚合进行中会话、到期 FSRS 队列、弱点画像与完成度统计 |
| `/api/csrf` | `GET` | 签发或刷新 `bagu_sid` 会话 Cookie 与签名 `x-bagu-csrf` 令牌 |
| `/api/evidence/delete` | `POST` | 软删除原始会话观测与对话记录，同时保留 FSRS 复习排期 |
| `/api/export` | `GET` | 导出并下载完整的 `bagu-workspace` v1 JSON 备份文件 |
| `/api/history` | `GET` | 读取历史训练会话、评估明细、FSRS 日志与迁移率统计 |
| `/api/history/activity` | `GET` | 按时间范围读取已完成的课程与练习，单次最多 186 天 |
| `/api/import` | `POST` | 预览或原子恢复经结构校验的 `bagu-workspace` JSON 备份 |
| `/api/sessions` | `POST` | 基于题卡当前快照创建新的练习模式或学习模式会话 |
| `/api/sessions/[id]` | `GET` | 加载完整会话状态、题卡快照、对话、观测事件与 FSRS 间隔预览 |
| `/api/sessions/[id]/answer` | `POST` | 提交理论作答或追问解释并流式返回考官回复 |
| `/api/sessions/[id]/checkpoint` | `POST` | 防抖保存代码草稿、文字草稿、辅助轮档位与累计耗时 |
| `/api/sessions/[id]/complete` | `POST` | 在单事务中提交单次会话结算、手动评分与用户确认的 FSRS 等级 |
| `/api/sessions/[id]/discard` | `POST` | 丢弃未完成会话草稿及其观测事件与消息记录，同时不影响 FSRS 历史 |
| `/api/sessions/[id]/evaluate` | `POST` | 执行评分标准评估（面试助手或离线静态回退）并校验引用证据 |
| `/api/sessions/[id]/give-up` | `POST` | 冻结当前尝试、开放参考答案并进入引导式复盘或结算复盘 |
| `/api/sessions/[id]/hint` | `POST` | 请求思路直觉、关键 API 或伪代码骨架提示并记录观测事件 |
| `/api/sessions/[id]/observe` | `POST` | 记录查看速查表、切换辅助轮等客户端行为观测事件 |
| `/api/sessions/[id]/pause` | `POST` | 将活跃会话切换至 `PAUSED` 并保存 `paused_from_stage` |
| `/api/sessions/[id]/resume` | `POST` | 将 `PAUSED` 会话恢复至暂停前阶段 |
| `/api/sessions/[id]/run` | `POST` | 在受控 Python 运行器中针对题卡用例执行提交代码 |
| `/api/sessions/[id]/scratchpad` | `POST` | 在受控 Python 运行器中执行不计分的自定义试跑片段以查看 stdout 与中间张量维度 |
| `/api/settings` | `GET, POST` | 读取或更新工作区隐私策略、编辑器默认项与模型提供方配置 |
| `/api/settings/test` | `POST` | 检测已配置模型提供方的连通性、鉴权状态与响应延迟 |
| `/api/sync` | `POST` | 扫描 `content/` 并原子同步题卡、版本快照与能力索引 |
| `/api/takeaways` | `DELETE, GET, POST` | 查询、保存或删除绑定题卡与原子能力的一句话避坑笔记 |
| `/api/weaknesses/[id]` | `POST` | 确认、忽略或更新跟踪中的弱点项状态 |
| `/api/weaknesses/enroll` | `POST` | 将考官建议的薄弱技能直接加入专项复习队列 |

## 4. SQLite 持久化表结构目录

`src/infrastructure/db/schema.ts` 共定义 15 张 SQLite 数据表。任何表名或字段名在代码中增删改而未同步更新下表，或仅改下表而未同步修改 Schema，都会直接使 `pnpm run verify-doc-catalog` 失败。

<!-- catalog:sqlite-tables -->
| 数据表 | 字段列表 | 职责 |
| :--- | :--- | :--- |
| `cards` | `id, slug, type, title, domain, difficulty, tags_json, source, task_key, content_path, content_revision, rubric_revision, content_hash, rubric_hash, fixtures_hash, active_snapshot_digest, time_budget_min, cheatsheet_refs_json, archived_at, compatibility_flag, updated_at` | 已发布题卡活跃索引与当前快照指针 |
| `skills` | `id, name, domain, description, created_at` | 跨题卡与评估共享的原子能力字典 |
| `card_skills` | `card_id, skill_id` | 题卡与所考察能力的多对多关联表 |
| `card_snapshots` | `digest, card_id, content_revision, rubric_revision, content_hash, rubric_hash, fixtures_hash, payload_json, created_at` | 会话锁定的不可变题面、测试用例与评分标准快照 |
| `review_items` | `id, card_id, skill_id, task_key, target_type, prompt, success_condition, compatible_snapshot_digest, status, version, created_at, updated_at` | 可排期的整题复习项或定向能力训练项 |
| `fsrs_states` | `review_item_id, state, due, stability, difficulty, elapsed_days, scheduled_days, learning_steps, reps, lapses, last_review, scheduler_version, scheduler_config_json, version, updated_at` | 每个复习项的实时 FSRS 记忆参数与到期时间 |
| `sessions` | `id, card_id, snapshot_digest, review_item_id, parent_session_id, retry_after_reveal, cleared_l1, mode, strictness, assist_level, stage, paused_from_stage, end_reason, version, draft_code, draft_answer, solution_exposed, pending_operation_id, elapsed_seconds, ai_suggested_rating, user_final_rating, debrief_summary_json, started_at, ended_at, updated_at` | 单次训练生命周期状态、草稿、并发版本号与复盘摘要 |
| `fsrs_review_logs` | `id, session_id, review_item_id, rating, reviewed_at, prior_state_json, next_state_json, scheduled_days, elapsed_days, scheduler_version, scheduler_config_json` | 满足 `(session_id, review_item_id)` 唯一约束的只追加复习日志 |
| `observations` | `id, session_id, card_id, event_type, payload_json, created_at, deleted_at` | 按时间排序的代码运行、速查表查阅、提示、快照及软删除标记 |
| `examiner_messages` | `id, session_id, stage, role, content, hint_tier, meta_json, created_at, deleted_at` | 会话内的多轮考官追问、用户回答与提示消息 |
| `assessments` | `id, session_id, card_id, rubric_revision, criterion_id, skill_id, verdict, evidence_ids_json, assistance_used_json, confidence, rationale, evaluator_type, evaluator_model, prompt_version, required, evidence_invalidated, created_at` | 绑定会话内证据 ID 的逐项评分标准结论 |
| `weakness_items` | `id, skill_id, task_key, title, description, status, evidence_count, distinct_attempt_count, severity_score, latest_session_id, supporting_assessment_ids_json, proposed_review_item_id, first_seen_at, last_seen_at, updated_at` | 驱动定向补强练习的长期能力薄弱项画像 |
| `personal_takeaways` | `id, card_id, skill_id, session_id, note, created_at, updated_at` | 用户在复盘中沉淀、并在考前冲刺视图聚合展示的一句话避坑笔记 |
| `app_settings` | `id, privacy_policy, default_mode, default_strictness, default_assist_level, retention_days, active_provider_id, providers_json, vim_enabled, updated_at` | 单例工作区偏好设置与模型提供方配置 |
| `sync_meta` | `key, value, updated_at` | 内容同步元数据与清单指纹 |

## 5. 内置内容库清单

`content/` 保存由 Git 管理的内置题库与速查表，数量由 `tests/content/seed-pack.test.ts` 与 `scripts/verify-doc-catalog.mjs` 联合校验。

<!-- catalog:content-pack -->
| 目录 | Markdown 文件数 | 覆盖范围 |
| :--- | :--- | :--- |
| `content/ai-coding` | `6` | NumPy/PyTorch 核心算子手撕题（自注意力、KV-Cache、RoPE、LayerNorm、Softmax、交叉熵） |
| `content/leetcode` | `100` | 力扣热题 100 全量算法题，含本地 Python 用例、结构适配器与参考解法 |
| `content/bagu` | `6` | 带多维版本化评分标准的 AI 系统与大模型深度理论题 |
| `content/syntax-drills` | `17` | 短时高频 Python/NumPy 语法微操（5 道速练 + 12 节 2 小时 Python 语法课程） |
| `content/cheatsheets` | `4` | 打开时自动记入会内观测事件的速查参考表 |

## 6. 仓库脚本目录

`package.json` 中的全部脚本如下所列，并自动校验所有文档中引用的 `pnpm` 命令是否真实存在。

<!-- catalog:npm-scripts -->
| 脚本名 | 职责 |
| :--- | :--- |
| `dev` | 启动绑定在 `127.0.0.1:3000` 的 Next.js 开发服务器 |
| `build` | 构建 Next.js 生产版本 |
| `start` | 在 `127.0.0.1:3000` 启动生产构建服务 |
| `lint` | 用 ESLint 检查 JavaScript 脚本，用 Oxlint 检查 TypeScript 和测试 |
| `typecheck` | 运行 TypeScript 7（`tsc --noEmit`）全仓类型检查 |
| `test` | 运行 Vitest 单元与集成测试套件 |
| `test:e2e` | 使用 Webpack 构建生产包并运行 Playwright 端到端测试 |
| `check:lines` | 强制校验除锁文件外所有文本文件不超过 500 行 |
| `sync-content` | 扫描 `content/` 并将题卡、能力与快照同步至 SQLite |
| `eval:check` | 回放人工标注的评估回归基线用例 |
| `verify-translation-pairing` | 校验中英文双语三元组、结构对齐与章节哈希 |
| `verify-translation-pairing:write` | 在同步修改中英文文档后重新签发 `.i18n.yaml` 记录 |
| `verify-doc-links` | 校验 Markdown 相对链接、行内仓库路径、代码 `doc/` 引用与 `@see` 反向绑定 |
| `verify-doc-catalog` | 校验 API 路由、页面、SQLite 表字段、脚本与源码归属的 1:1 双射 |
| `verify-type-equiv` | 校验文档 `ts type-equiv` 契约代码块与 TypeScript 源码的 1:1 等价性 |
| `verify-doc-typecheck` | 基于 `tsconfig.json` 编译文档中的 `ts check` TypeScript 代码片段 |
| `verify-doc-code-coupling` | 强制执行子系统代码与文档的双向哈希校验及 Git Diff 协同变更规则 |
| `doc:sync` | 并行运行全部 7 项文档与代码双向同步校验门禁 |
| `doc:sync:stamp` | 一键重签发全部 `.i18n.yaml` 双语记录与 `doc/code-doc-sync.yaml` 同步账本 |
