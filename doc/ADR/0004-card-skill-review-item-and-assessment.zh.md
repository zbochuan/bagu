# ADR-0004：题卡、能力、复习项与评估

[English](0004-card-skill-review-item-and-assessment.md) | 中文

| 字段 | 内容 |
| :--- | :--- |
| 状态 | Accepted。第 3 节第 4 条部分由 [ADR-0010](0010-desktop-english-first-and-goal-oriented-navigation.zh.md) 修订 |
| 日期 | 2026-12-28 |
| 修订范围 | [ADR-0001](0001-product-shape-and-examiner-centric-workspace.zh.md) 第 2.2、2.6–2.7 节及 [ADR-0002](0002-local-first-dual-store-and-core-architecture.zh.md) 第 2.2–2.3 节 |

## 1. 背景

候选人能正确实现注意力缩放，却需要提示才能让掩码按预期广播。整题只有一个分数，难以判断哪一步值得重练。每漏一个细节都重做整题，又会耗尽有限的练习时间。

## 2. 各类标识的含义

| 实体 | 标识与职责 |
| :--- | :--- |
| 题卡（Card） | `card_id` 标识可复用的题面、测试数据与评分标准，跨[修订版本](0008-content-revisions-and-index-sync.zh.md)保持稳定。 |
| 能力（Skill） | `skill_id` 标识多道题共用的具体能力。一张题卡可通过 `card_skills` 关联多项能力。 |
| 训练会话（Session） | `session_id` 标识一次作答，绑定固定的题卡版本、模式与可选的目标复习项。 |
| 观察记录（Observation） | `observation_id` 指向该次会话中的运行、查阅、提示或消息。 |
| 评估（Assessment） | `assessment_id` 记录对某个评分点及其能力的判断，附[证据](0007-rubrics-evidence-and-evaluation.zh.md)。一次会话可产生多条评估。 |
| 复习项（ReviewItem） | `review_item_id` 标识一道可重复检验的任务，包含提问与通过条件。任务可覆盖整张题卡，也可聚焦某项能力的专项练习。 |

例如，`attention.self` 和 `attention.multi_head` 都考察 `tensor.mask_broadcast`。掩码出错后，可以安排将 `(B, K)` 变为 `(B, 1, 1, K)` 的专项任务。用户实际尝试该任务后才能给它评回忆等级。无需因此单独安排缩放复习。

## 3. 复习调度与训练计划

同一次作答产生两类结果。能力画像汇总逐项评估，排期只接受用户确认的回忆评级。

```text
CardRevision ─── Session ─── Observation ─── Assessment ─── Skill
                    │                                         │
                    │ 0..1                                    ▼
                ReviewItem                              Skill Profile
                    │
                    ▼
                用户确认评级 → FSRS 排期与流水
```

1. 应用在作答前最多选定一个目标复习项。未指定目标的会话仍可记录证据。额外发现可转为后续任务建议，任务键相同且版本兼容时复用已有的活跃复习项。
2. 用户按 [Anki 的评级含义](https://docs.ankiweb.net/manual/studying)给实际尝试的目标评回忆等级。未能回忆用 `Again`，艰难想起用 `Hard`，正常想起用 `Good`，轻松想起用 `Easy`。看过答案后的成功不能证明独立回忆。未检验回忆时可跳过评级。面试表现单独反馈。
3. `fsrs_states` 以 `review_item_id` 为键。`fsrs_review_logs` 仅追加记录，保存会话、评级、实际复习时间、前后状态与调度配置引用。通过适配器固定 [ts-fsrs 库与模型版本](https://open-spaced-repetition.github.io/ts-fsrs/guide/migration)，升级前测试持久化、回放和迁移。
4. 今日作战台优先提供继续训练、到期复习和空队列时的入门题。v0.2 的训练计划器结合可用分钟数，以及用户选填的目标岗位和面试日期，安排到期任务、已验证的薄弱点与新题。显示预计用时，允许换题。暂缓任务时保留原到期日。

## 4. 边界与取舍

保留模块化单体。Next.js 路由调用 `application/` 用例。`core/` 管理内容、会话、评估、能力、调度与计划规则。`infrastructure/` 实现文件系统、SQLite/Drizzle、Python、LLM 和 FSRS 适配器。ADR-0002 的七张表作为初始清单。应用层控制事务边界，领域层可以用替身适配器运行。

v0.1 采用人工维护的能力标识和明确的任务。v0.2 再聚合跨题表现。出题成本有所增加，但无需给每个标签排期。项目面可以复用会话和证据模型，资料权限与评价标准仍需另行决策。

**验收场景**　同一次作答中，缩放通过、广播出错。确认整题评级后，只有该复习项的排期推进。建议的掩码专项练习在实际作答并评级前没有复习流水。
